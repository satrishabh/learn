**Baseline:** NestJS 12.6 with TypeScript 6.0, `@nestjs/bullmq` 12 with BullMQ 6, `@nestjs/graphql` 14 with
Apollo Server 5, Node.js 24.
**Prerequisites:** *Auth, guards and testing*, and *Sync vs async communication* in the Microservices course.

## What you will learn
You will connect Nest services with message patterns and events, move slow work onto a BullMQ queue, and
expose a code-first GraphQL API. You will also learn when each one is worth its running cost.

## Transports: requests and events
`@nestjs/microservices` gives one programming model over several transports: TCP, Redis, NATS, MQTT, RabbitMQ,
Kafka and gRPC. A handler is a controller method with one of two decorators:

| Decorator | Client call | Meaning |
|---|---|---|
| `@MessagePattern({ cmd: 'progress.get' })` | `client.send(pattern, data)` | Request-response: the return value is the reply |
| `@EventPattern('lesson.completed')` | `client.emit(pattern, data)` | Fire-and-forget: no reply |

The traps:
- `send()` returns a **cold** Observable: nothing is sent until you subscribe, for example with
  `lastValueFrom`. `emit()` is **hot** and dispatches at once.
- Always add the RxJS `timeout` operator to `send()`. Without it, a hung service makes the caller wait for ever.
- The TCP transport has no broker, so nothing stores a message. If the receiver is down, the event is lost.
  For events that must survive restarts, use a broker that persists messages, such as Kafka or RabbitMQ with
  durable queues, and make handlers idempotent, because brokers redeliver.

One process can serve HTTP and a transport together: call `app.connectMicroservice(options)` and then
`app.startAllMicroservices()` before `app.listen()`.

## Background jobs with BullMQ
Sending an email or resizing an image shouldn't hold an HTTP request open. Put a **job** on a queue and return
straight away. A **worker** processes it later, in the same service or another one. BullMQ stores queues in
Redis, so jobs survive a restart, and failed jobs are retried with backoff. This snippet type-checks, but it
needs a Redis server to run:

```typescript
import { BullModule, InjectQueue, Processor, WorkerHost } from '@nestjs/bullmq';
import { Injectable, Module } from '@nestjs/common';
import { Job, Queue } from 'bullmq';

interface WelcomeEmail { to: string; name: string }

@Injectable()
export class SignupService {
  constructor(@InjectQueue('emails') private readonly emails: Queue<WelcomeEmail>) {}

  async signUp(to: string, name: string) {
    await this.emails.add('welcome', { to, name }, { attempts: 5, backoff: { type: 'exponential', delay: 1000 } });
  }
}

@Processor('emails', { concurrency: 5 })
export class EmailProcessor extends WorkerHost {
  async process(job: Job<WelcomeEmail>): Promise<void> {
    console.log(`welcome email to ${job.data.to}, attempt ${job.attemptsMade + 1}`);
  }
}

@Module({
  imports: [BullModule.forRoot({ connection: { host: 'localhost', port: 6379 } }), BullModule.registerQueue({ name: 'emails' })],
  providers: [SignupService, EmailProcessor],
})
export class EmailModule {}
```

A job can run more than once (a worker can crash after sending but before marking the job done), so make
`process` safe to repeat.

## GraphQL, code first
Install `@nestjs/graphql @nestjs/apollo @apollo/server @as-integrations/express5 graphql`. In the code-first
style, decorated classes are the source of truth and Nest generates the schema:

- `@ObjectType()` and `@Field()` describe output types. A property without `@Field()` isn't exposed.
- A `@Resolver(() => Topic)` class holds `@Query()` and `@Mutation()` methods.
- `@ResolveField()` computes one field of a parent object, such as `Topic.lessons`.
- `GraphQLModule.forRoot<ApolloDriverConfig>({ driver: ApolloDriver, autoSchemaFile: true })` wires it up.

The trap is **N+1 queries**. A `@ResolveField` runs once *per parent*, so a list of 50 topics makes 50 lesson
queries. A DataLoader, created per request, collects those keys and loads them in one batch.

GraphQL helps when many clients need different shapes of the same data. For one web app and a few
services, REST is simpler to cache, secure and monitor.

## Worked example
In a project from `nest new`, run `npm install @nestjs/microservices`. This file runs a progress-service
on TCP port 4010 and a content-service client in one process. Save as `src/progress.ts`:

```typescript
import { Controller, Inject, Injectable, Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import {
  ClientProxy, ClientsModule, EventPattern, MessagePattern, MicroserviceOptions, Payload, Transport,
} from '@nestjs/microservices';
import { lastValueFrom, timeout } from 'rxjs';

interface LessonCompleted {
  userId: string;
  lessonId: number;
}

// ---- progress-service: answers requests and reacts to events ----
@Controller()
export class ProgressHandlers {
  private readonly completed = new Map<string, Set<number>>();

  @EventPattern('lesson.completed')
  onCompleted(@Payload() event: LessonCompleted) {
    const done = this.completed.get(event.userId) ?? new Set<number>();
    done.add(event.lessonId); // a Set makes a repeated event harmless
    this.completed.set(event.userId, done);
  }

  @MessagePattern({ cmd: 'progress.get' })
  get(@Payload() userId: string) {
    return { userId, completed: this.completed.get(userId)?.size ?? 0 };
  }
}

@Module({ controllers: [ProgressHandlers] })
export class ProgressModule {}

// ---- content-service: a client of progress-service ----
@Injectable()
export class ProgressClient {
  constructor(@Inject('PROGRESS') private readonly client: ClientProxy) {}

  completed(event: LessonCompleted) {
    return lastValueFrom(this.client.emit('lesson.completed', event));
  }

  progressOf(userId: string) {
    return lastValueFrom(this.client.send({ cmd: 'progress.get' }, userId).pipe(timeout(2000)));
  }

  unknown() {
    return lastValueFrom(this.client.send({ cmd: 'progress.delete' }, 'asha').pipe(timeout(2000)));
  }
}

@Module({
  imports: [ClientsModule.register([{ name: 'PROGRESS', transport: Transport.TCP, options: { port: 4010 } }])],
  providers: [ProgressClient],
})
export class ContentModule {}

async function main() {
  const progress = await NestFactory.createMicroservice<MicroserviceOptions>(ProgressModule, {
    transport: Transport.TCP,
    options: { port: 4010 },
    logger: false,
  });
  await progress.listen();

  const content = await NestFactory.createApplicationContext(ContentModule, { logger: false });
  const client = content.get(ProgressClient);

  await client.completed({ userId: 'asha', lessonId: 132 });
  await client.completed({ userId: 'asha', lessonId: 133 });
  await client.completed({ userId: 'asha', lessonId: 133 }); // delivered twice
  console.log(await client.progressOf('asha'));
  console.log(await client.progressOf('ravi'));
  try {
    await client.unknown();
  } catch (e) {
    console.log('error:', (e as { message?: string }).message ?? e);
  }

  await content.close();
  await progress.close();
}

void main();
```

Compile with `npx tsc -p tsconfig.build.json`, then run `node dist/progress.js`. Expected output:

```text
{ userId: 'asha', completed: 2 }
{ userId: 'ravi', completed: 0 }
error: There is no matching message handler defined in the remote service.
```

Three events arrived, but the duplicate didn't count twice. Asking for a pattern nobody handles fails fast
with an error, rather than hanging.

## Practice and self-review
- Remove `lastValueFrom` from `progressOf` and log the result. Why was no request sent?
- Stop the progress-service before the first `completed` call. What happens to the event, and what would a
  broker change?
- Make `get` wait 3 seconds before it returns. What does `progressOf` throw, and after how long?
- A GraphQL query lists 20 topics with their lessons. How many lesson queries run without DataLoader, and with it?

## References
- [NestJS: microservices overview](https://docs.nestjs.com/microservices/basics)
- [NestJS: queues with BullMQ](https://docs.nestjs.com/techniques/queues)
- [NestJS: GraphQL resolvers](https://docs.nestjs.com/graphql/resolvers)
- [BullMQ documentation](https://docs.bullmq.io/)
