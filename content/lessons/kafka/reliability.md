## Delivery guarantees

- **At-most-once**: commit before processing (may lose)
- **At-least-once**: commit after processing (may duplicate). Make consumers **idempotent**
- **Exactly-once**: idempotent producer + transactions, within Kafka

## Durable producers

Producer settings for durability: `acks=all`, `enable.idempotence=true`, `min.insync.replicas=2` on the topic.

Use a **Schema Registry** with Avro, Protobuf or JSON Schema so producers cannot break consumers, and evolve schemas compatibly (add optional fields, never rename).

Send poison messages to a **dead-letter topic** instead of blocking the partition.