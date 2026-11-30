## When microservices make sense

Microservices trade code complexity for operational complexity.

**Benefits**: independent deploys, independent scaling, team autonomy, technology choice per service.

## Costs you take on

**Costs**: network failures, distributed data, harder debugging, more infrastructure.

Start with a **modular monolith** and split when team size or scaling needs demand it. Split along **business capabilities** (bounded contexts in DDD), not technical layers.

This project is a small example: content (Spring Boot), auth (NestJS) and progress (Go) each own their own tables.