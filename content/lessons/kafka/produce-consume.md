**Baseline:** Apache Kafka 4.4 (the `apache/kafka:4.4.0` image, in KRaft mode) and the Python client `confluent-kafka` 2.16.

## Produce and consume

```bash
docker run -d --name kafka -p 9092:9092 apache/kafka:4.4.0
docker exec kafka /opt/kafka/bin/kafka-topics.sh --create --topic lesson-completed --partitions 3 --bootstrap-server localhost:9092
```

## A minimal producer and consumer

```python
from confluent_kafka import Producer, Consumer
import json

p = Producer({'bootstrap.servers': 'localhost:9092', 'enable.idempotence': True})
p.produce('lesson-completed', key='user-7', value=json.dumps({'lessonId': 42}))
p.flush()

c = Consumer({'bootstrap.servers': 'localhost:9092', 'group.id': 'stats', 'auto.offset.reset': 'earliest'})
c.subscribe(['lesson-completed'])
while True:
    msg = c.poll(1.0)
    if msg and not msg.error():
        print(msg.key(), json.loads(msg.value()))
```

## What each part does

- **The key decides the partition.** The producer hashes the key (`user-7`) to pick one of the topic's three
  partitions. Every event for that user lands in the same partition, so they are read **in order**. Kafka only
  orders events within a partition, never across a whole topic.
- **`flush()`** waits until every buffered message has been delivered or has failed. Without it, a short script
  can exit before anything is sent.
- **`enable.idempotence`** stops the producer's own retries from writing duplicates. It does not stop your
  application from sending the same event twice.
- **`group.id`** makes the consumer part of a **consumer group**. Kafka shares the topic's partitions between the
  consumers in a group, and gives each partition to one consumer at a time. So three partitions allow at most three
  busy consumers in the `stats` group. A second group (for example `emails`) reads every event again,
  independently.
- **Offsets** record how far the group has read. `auto.offset.reset: earliest` only applies when the group has no
  saved offset yet. By default the client commits offsets automatically in the background. After a crash, the
  group restarts from the last committed offset, so some events can be processed twice. Make consumers
  **idempotent**, for example by keying writes on the event's id.
- In a real service, stop the loop on shutdown and call `c.close()`, so the group hands the partitions to
  another consumer straight away.