## Beyond the basics

- **Microservices transport**: `@nestjs/microservices` supports TCP, Redis, NATS, Kafka and gRPC with `@MessagePattern` handlers
- **Background jobs**: BullMQ queues with `@nestjs/bullmq` for emails and heavy work
- **GraphQL**: code-first resolvers with `@nestjs/graphql`; use DataLoader to avoid N+1 queries
- **Config**: `@nestjs/config` with schema validation of env vars
- **Health**: `@nestjs/terminus`

```ts
@Processor('emails')
export class EmailProcessor extends WorkerHost {
  async process(job: Job<{ to: string }>) {
    await this.mailer.send(job.data.to);
  }
}
```

## Add features when you need them

Start with a single HTTP API. Add transports, queues, GraphQL or health checks when a real requirement appears, because each one adds work to run, secure and monitor.