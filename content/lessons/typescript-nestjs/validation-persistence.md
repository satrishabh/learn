**Baseline:** NestJS 12.6 with TypeScript 6.0 (the versions `nest new` installs), class-validator 0.15,
TypeORM 1.1, Node.js 24.
**Prerequisites:** *NestJS modules, controllers and providers*.

## What you will learn
You will reject bad input at the edge with DTO classes and a global `ValidationPipe`, store data through a
TypeORM repository, and turn database errors into clear HTTP responses.

## Types vanish, so validate at run time
TypeScript types are erased when the code is compiled. A parameter typed `CreateLessonDto` can receive any
JSON at all. Runtime validation closes that gap.

A **DTO** (data transfer object) is a **class**, not an interface, whose properties carry class-validator
decorators such as `@IsNotEmpty()` or `@IsInt()`. It must be a class because decorators and type metadata only
exist on classes. `ValidationPipe` turns the request body into an instance of the DTO, runs the validators,
and answers `400 Bad Request` with every message before your method runs.

Three options do most of the work:

| Option | Effect |
|---|---|
| `whitelist: true` | Strips properties that have no validator, so a client can't set `id` or `role` |
| `forbidNonWhitelisted: true` | Rejects such properties with a 400 instead of silently stripping them |
| `transform: true` | Hands your method a real DTO instance, and converts route and query parameters to their declared types |

The traps:
- `transform: true` does **not** turn `"3"` into `3` inside a JSON body. Send real numbers, or add
  `@Type(() => Number)` from class-transformer.
- Nested objects are only checked with `@ValidateNested()` plus `@Type(() => ChildDto)`.
- A pipe set with `app.useGlobalPipes()` in `main.ts` doesn't apply in e2e tests, which never run `main.ts`.
  Registering it as the `APP_PIPE` provider in a module fixes that (see *Auth, guards and testing*).

## Persistence with TypeORM
`TypeOrmModule.forRoot()` opens the connection once, in the root module. `TypeOrmModule.forFeature([Lesson])`
makes a `Repository<Lesson>` injectable in a feature module, with `@InjectRepository(Lesson)`. An **entity** is a
class whose decorators (`@Entity`, `@Column`, `@PrimaryGeneratedColumn`) describe a table.

- Keep the DTO and the entity separate. The DTO is your public contract; the entity is your storage.
- `synchronize: true` changes the schema to match your entities at startup. Use it only in demos and tests.
  In production, use migrations, for the same reasons as Flyway in the Spring Boot course.
- Let the database enforce uniqueness. Checking "does this slug exist?" first is a race between two requests.
  Instead, catch the unique-constraint error and answer `409 Conflict`.

Prisma is a popular alternative: a schema file generates a typed client. The ideas are the same. This
project's `auth-service` uses TypeORM for its `User` entity, with bcrypt for password hashes.

## Worked example
In a project from `nest new`, run `npm install @nestjs/typeorm typeorm sql.js class-validator class-transformer`.
sql.js is SQLite compiled to WebAssembly, so the example needs no database server. Save as `src/demo.ts`:

```typescript
import { Body, ConflictException, Controller, Get, Injectable, Module, Post, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { InjectRepository, TypeOrmModule } from '@nestjs/typeorm';
import { IsIn, IsInt, IsNotEmpty, Matches, Min } from 'class-validator';
import { Column, Entity, PrimaryGeneratedColumn, QueryFailedError, Repository } from 'typeorm';

@Entity()
export class Lesson {
  @PrimaryGeneratedColumn() id: number;
  @Column({ unique: true }) slug: string;
  @Column() title: string;
  @Column() step: number;
  @Column() stage: string;
}

export class CreateLessonDto {
  @Matches(/^[a-z0-9-]+$/, { message: 'slug must be lower-case words joined by hyphens' })
  slug: string;

  @IsNotEmpty()
  title: string;

  @IsInt()
  @Min(1)
  step: number;

  @IsIn(['STARTER', 'INTERMEDIATE', 'ADVANCED', 'DEEP_DIVE'])
  stage: string;
}

@Injectable()
export class LessonsService {
  constructor(@InjectRepository(Lesson) private readonly lessons: Repository<Lesson>) {}

  async create(dto: CreateLessonDto): Promise<Lesson> {
    try {
      return await this.lessons.save(this.lessons.create(dto));
    } catch (e) {
      if (e instanceof QueryFailedError && /UNIQUE/.test(e.message)) {
        throw new ConflictException(`slug '${dto.slug}' is taken`);
      }
      throw e;
    }
  }

  findAll(): Promise<Lesson[]> {
    return this.lessons.find({ order: { step: 'ASC' } });
  }
}

@Controller('lessons')
export class LessonsController {
  constructor(private readonly service: LessonsService) {}

  @Post()
  create(@Body() dto: CreateLessonDto) {
    return this.service.create(dto);
  }

  @Get()
  findAll() {
    return this.service.findAll();
  }
}

@Module({
  imports: [
    TypeOrmModule.forRoot({ type: 'sqljs', entities: [Lesson], synchronize: true }), // demo only
    TypeOrmModule.forFeature([Lesson]),
  ],
  controllers: [LessonsController],
  providers: [LessonsService],
})
export class DemoModule {}

async function main() {
  const app = await NestFactory.create(DemoModule, { logger: false });
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
  await app.listen(0); // any free port
  const url = `${await app.getUrl()}/lessons`;

  const post = async (body: object) => {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    console.log(res.status, await res.text());
  };

  await post({ slug: 'dto-validation', title: 'DTO validation', step: 3, stage: 'INTERMEDIATE' });
  await post({ slug: 'DTO Validation', title: '', step: '3', stage: 'EXPERT' });
  await post({ slug: 'auth', title: 'Auth', step: 4, stage: 'INTERMEDIATE', id: 99 });
  await post({ slug: 'dto-validation', title: 'Again', step: 5, stage: 'STARTER' });
  const res = await fetch(url);
  console.log(res.status, await res.text());
  await app.close();
}

void main();
```

Compile with `npx tsc -p tsconfig.build.json`, then run `node dist/demo.js`. Expected output:

```text
201 {"id":1,"slug":"dto-validation","title":"DTO validation","step":3,"stage":"INTERMEDIATE"}
400 {"message":["slug must be lower-case words joined by hyphens","title should not be empty","step must not be less than 1","step must be an integer number","stage must be one of the following values: STARTER, INTERMEDIATE, ADVANCED, DEEP_DIVE"],"error":"Bad Request","statusCode":400}
400 {"message":["property id should not exist"],"error":"Bad Request","statusCode":400}
409 {"message":"slug 'dto-validation' is taken","error":"Conflict","statusCode":409}
200 [{"id":1,"slug":"dto-validation","title":"DTO validation","step":3,"stage":"INTERMEDIATE"}]
```

The second request breaks a rule on every field, and all five messages come back together, so the client can fix everything in one go. Its `step` was the
string `"3"`, and `transform: true` didn't convert it. The third request never reached the service.

## Practice and self-review
- Remove `forbidNonWhitelisted: true` and rerun. What happens to the `id: 99` request, and which `id` is stored?
- Add `@Type(() => Number)` to `step`. Which messages disappear from the second response?
- Change `CreateLessonDto` to an `interface`. Why does validation stop working, without a compile error?
- Write `UpdateLessonDto` in which every field is optional but still validated when present.

## References
- [NestJS: validation](https://docs.nestjs.com/techniques/validation)
- [NestJS: SQL with TypeORM](https://docs.nestjs.com/techniques/database)
- [class-validator decorators](https://github.com/typestack/class-validator#validation-decorators)
- [TypeORM: entities](https://typeorm.io/docs/entity/entities/)
