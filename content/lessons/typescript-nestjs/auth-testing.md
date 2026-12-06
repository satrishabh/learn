**Baseline:** NestJS 12.6 with TypeScript 6.0, `@nestjs/jwt` 12, supertest 7, Node.js 24.
**Prerequisites:** *DTO validation and persistence*.

## What you will learn
You will protect routes with guards that check a JWT and a role, see where interceptors and exception
filters fit in a request, and test the unhappy paths (401, 403 and 400) end to end.

## Where each piece runs
A request passes through Nest's pieces in a fixed order:

1. **Middleware**: plain Express-style functions, such as request logging.
2. **Guards** decide *whether* the request may continue. They return `true` or throw.
3. **Interceptors** wrap the handler: code before and after it, for timing, caching or reshaping the response.
4. **Pipes** validate and transform the arguments, as `ValidationPipe` does.
5. The **handler** runs.
6. **Exception filters** turn anything thrown along the way into a response.

Because guards run before pipes, an anonymous request whose body fails validation gets 401, not 400. That's
what you want: don't tell strangers how your payloads are validated. Malformed JSON is different: the body
parser is middleware, so it answers 400 before any guard runs.

## Guards for authentication and roles
Split the job in two, as Spring Security does:

- An **authentication guard** reads `Authorization: Bearer <token>`, verifies the JWT's signature and expiry with
  `JwtService.verifyAsync`, and stores the claims on `request.user`. Any failure throws
  `UnauthorizedException` (401).
- A **roles guard** reads the roles a handler requires and compares them with `request.user.roles`. A mismatch
  throws `ForbiddenException` (403).

`Reflector.createDecorator<string[]>()` creates a typed `@Roles([...])` decorator, and the guard reads it with
`reflector.get(Roles, context.getHandler())`. `@UseGuards(JwtAuthGuard, RolesGuard)` runs them in that
order. To protect everything by default, register the guard as the `APP_GUARD` provider and mark the few
public routes with a `@Public()` decorator.

Traps: keep the signing secret in configuration, never in code. Keep tokens short-lived, because a JWT is
valid until it expires even after the user logs out. Many teams use `@nestjs/passport` with `passport-jwt`
for the same job; the guard logic is the same.

## Test the paths that protect users
`Test.createTestingModule({ imports: [...] })` builds the real module graph. Call
`.overrideProvider(X).useValue(fake)` before `.compile()` to swap a dependency, such as a mailer, for a fake.
`createNestApplication()` plus supertest sends real HTTP requests through every guard, pipe and filter, with no
open port.

Test the failures first: no token (401), a forged token (401), the wrong role (403) and a bad payload (400).
A happy-path test alone passes even when the guard is missing. Make the test build the app the same way
production does: anything configured only in `main.ts` is missing from the test app. That's why the
example registers `ValidationPipe` as `APP_PIPE`.

## Worked example
In a project from `nest new`, run `npm install @nestjs/jwt class-validator class-transformer`. Save as
`src/lessons.ts`:

```typescript
import {
  Body, CanActivate, Controller, ExecutionContext, ForbiddenException, Get, Injectable, Module, Post,
  UnauthorizedException, UseGuards, ValidationPipe,
} from '@nestjs/common';
import { APP_PIPE, Reflector } from '@nestjs/core';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { IsNotEmpty } from 'class-validator';

export const Roles = Reflector.createDecorator<string[]>();

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(private readonly jwt: JwtService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const [scheme, token] = (request.headers.authorization ?? '').split(' ');
    if (scheme !== 'Bearer' || !token) throw new UnauthorizedException();
    try {
      request.user = await this.jwt.verifyAsync(token); // checks the signature and expiry
    } catch {
      throw new UnauthorizedException();
    }
    return true;
  }
}

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const required = this.reflector.get(Roles, context.getHandler());
    if (!required) return true;
    const roles: string[] = context.switchToHttp().getRequest().user?.roles ?? [];
    if (!required.some((role) => roles.includes(role))) throw new ForbiddenException();
    return true;
  }
}

export class CreateLessonDto {
  @IsNotEmpty()
  title: string;
}

@Controller('lessons')
export class LessonsController {
  @Get()
  list() {
    return ['Bootstrap a project', 'DTO validation and persistence'];
  }

  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard) // who are you? then: may you?
  @Roles(['editor'])
  create(@Body() dto: CreateLessonDto) {
    return { title: dto.title };
  }
}

@Module({
  imports: [JwtModule.register({ secret: process.env.JWT_SECRET ?? 'dev-only-secret', signOptions: { expiresIn: '15m' } })],
  controllers: [LessonsController],
  providers: [JwtAuthGuard, RolesGuard, { provide: APP_PIPE, useValue: new ValidationPipe({ whitelist: true }) }],
})
export class LessonsModule {}
```

Save as `test/lessons.e2e-spec.ts`. It uses Node's built-in test runner, so it runs without extra setup. The
Jest that `nest new` configures accepts the same code if you drop the `node:test` import and rename `before`
and `after` to `beforeAll` and `afterAll`.

```typescript
import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { after, before, describe, it } from 'node:test';
import request from 'supertest';
import { LessonsModule } from '../src/lessons';

describe('lessons API', () => {
  let app: INestApplication;
  let jwt: JwtService;

  before(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [LessonsModule] }).compile();
    app = moduleRef.createNestApplication({ logger: false });
    await app.init();
    jwt = moduleRef.get(JwtService);
  });

  after(() => app.close());

  const post = (token: string | null, body: object) => {
    const req = request(app.getHttpServer()).post('/lessons');
    return (token ? req.auth(token, { type: 'bearer' }) : req).send(body);
  };
  const tokenFor = (roles: string[]) => jwt.signAsync({ sub: 'asha', roles });

  it('lets anyone read', async () => {
    await request(app.getHttpServer()).get('/lessons').expect(200);
  });
  it('401 without a token', async () => {
    await post(null, { title: 'Guards' }).expect(401);
  });
  it('401 with a forged token', async () => {
    await post('not.a.jwt', { title: 'Guards' }).expect(401);
  });
  it('403 for a learner', async () => {
    await post(await tokenFor(['learner']), { title: 'Guards' }).expect(403);
  });
  it('400 for an empty title', async () => {
    await post(await tokenFor(['editor']), { title: '' }).expect(400);
  });
  it('201 for an editor', async () => {
    await post(await tokenFor(['editor']), { title: 'Guards' }).expect(201, { title: 'Guards' });
  });
});
```

Compile everything to a scratch folder and run the tests:

```bash
npx tsc -p tsconfig.json --outDir build
node --test --test-reporter=spec build/test/lessons.e2e-spec.js
```

Expected output (your timings will differ):

```text
▶ lessons API
  ✔ lets anyone read (70.5383ms)
  ✔ 401 without a token (31.1999ms)
  ✔ 401 with a forged token (10.3209ms)
  ✔ 403 for a learner (16.3848ms)
  ✔ 400 for an empty title (17.5589ms)
  ✔ 201 for an editor (11.466ms)
✔ lessons API (604.6988ms)
ℹ tests 6
ℹ suites 1
ℹ pass 6
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 2963.7931
```

## Practice and self-review
- Swap the order to `@UseGuards(RolesGuard, JwtAuthGuard)`. Which tests now fail, and why? (Look at what `request.user` holds when `RolesGuard` runs.)
- Sign a token with a different secret and send it. Which line of `JwtAuthGuard` rejects it?
- Write a `TimingInterceptor` that logs how long each handler took. Where in the request order does it run?
- Make `JwtAuthGuard` global with `APP_GUARD` and add a `@Public()` decorator for `GET /lessons`.

## References
- [NestJS: guards](https://docs.nestjs.com/guards)
- [NestJS: authentication](https://docs.nestjs.com/security/authentication)
- [NestJS: testing](https://docs.nestjs.com/fundamentals/testing)
- [Node.js: test runner](https://nodejs.org/api/test.html)
