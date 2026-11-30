## Validate and store data

Validate input with `class-validator` DTOs and a global `ValidationPipe({ whitelist: true })`. Persist with TypeORM or Prisma. This project's `auth-service` shows a TypeORM entity, bcrypt password hashing and JWT issuing.

## Reject bad input early

A DTO with validators rejects malformed requests before they reach business logic. `whitelist: true` strips properties the DTO does not declare, so clients cannot set fields they should not control.