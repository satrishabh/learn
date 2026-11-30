## Data across services

**Database per service**: no other service reads your tables directly; they use your API or events.

**Sagas** replace distributed transactions with a sequence of local transactions plus compensating actions:

```text
OrderCreated -> ReservePayment -> ReserveStock
                       \-- on failure: RefundPayment, CancelOrder
```

## Publishing reliable events

**Transactional outbox** avoids the dual-write problem (DB updated but event lost):

1. In the same DB transaction, write the business row and an `outbox` row
2. A relay (or Debezium CDC) publishes outbox rows to Kafka
3. Consumers are **idempotent** (dedupe by event ID)

**CQRS** separates write models from read-optimized views built from events.