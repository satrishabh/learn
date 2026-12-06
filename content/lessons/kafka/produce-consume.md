**Baseline:** Apache Kafka 4.4 (the `apache/kafka:4.4.0` image, in KRaft mode) and the Python client `confluent-kafka` 2.16. **Prerequisites:** "Topics, partitions and consumer groups", Docker, and
basic Python.

## What you will learn
How to send keyed events to a topic from Python and read them back with a consumer group: how the key picks the
partition, why Python and Java clients can disagree about it, how committed offsets let a group resume, and why a
second group reads every event again.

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
- **Which hash depends on the client.** The Java client hashes keys with murmur2. `confluent-kafka`, built on
  librdkafka, defaults to `consistent_random` (CRC32), so the same key can land on a different partition when a
  Java and a Python service write to the same topic. Set `'partitioner': 'murmur2_random'` in Python to match Java.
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

## Worked example
The loop above never ends, which suits a service but not a lesson. This version produces six events for three
users, reads them back with a bounded loop, and shows what consumer groups and committed offsets do. Start the
broker as in "Produce and consume" above (the script creates its own topic), install `pip install
confluent-kafka==2.16.2`, and save as `produce_consume.py`:

```python
import json
import time
import uuid

from confluent_kafka import Consumer, KafkaException, Producer
from confluent_kafka.admin import AdminClient, NewTopic

BROKER = "localhost:9092"
TOPIC = f"lesson-completed-{uuid.uuid4().hex[:8]}"     # a fresh topic, so every run starts empty

admin = AdminClient({"bootstrap.servers": BROKER})
admin.create_topics([NewTopic(TOPIC, num_partitions=3, replication_factor=1)])[TOPIC].result()

# Produce: the key picks the partition. murmur2_random matches the Java client's default partitioner.
partition_of = {}
def delivered(err, msg):
    if err:
        raise KafkaException(err)
    partition_of.setdefault(msg.key().decode(), set()).add(msg.partition())

producer = Producer({"bootstrap.servers": BROKER, "enable.idempotence": True, "partitioner": "murmur2_random"})
events = [("user-7", 41), ("user-9", 41), ("user-7", 42), ("user-3", 41), ("user-7", 43), ("user-9", 42)]
for user, lesson in events:
    producer.produce(TOPIC, key=user, value=json.dumps({"lessonId": lesson}), on_delivery=delivered)
left = producer.flush(10)                          # wait for every delivery report
print(f"produced {len(events)} events, {left} still queued")
for user in sorted(partition_of):
    print(f"{user}: every event on one partition: {len(partition_of[user]) == 1}")

def read_all(group, expect, timeout=30):
    """Read until `expect` events arrived or `timeout` passed; commit and leave the group."""
    consumer = Consumer({"bootstrap.servers": BROKER, "group.id": group, "auto.offset.reset": "earliest",
                         "enable.auto.commit": False})
    consumer.subscribe([TOPIC])
    seen, deadline = [], time.monotonic() + timeout
    try:
        while len(seen) < expect and time.monotonic() < deadline:
            msg = consumer.poll(0.5)
            if msg is None:
                continue
            if msg.error():
                raise KafkaException(msg.error())
            seen.append((msg.key().decode(), json.loads(msg.value())["lessonId"]))
            consumer.commit(message=msg, asynchronous=False)    # this event is done: record the offset
    finally:
        consumer.close()                                        # leave the group straight away
    return seen

stats = read_all("stats", expect=len(events))
user7 = [lesson for user, lesson in stats if user == "user-7"]
print(f"stats group read {len(stats)} events; user-7 in order: {user7}")
print(f"stats group again, from its committed offsets: {len(read_all('stats', expect=1, timeout=8))} new events")
print(f"emails group, a second group: {len(read_all('emails', expect=len(events)))} events")
```

Expected output:

```text
produced 6 events, 0 still queued
user-3: every event on one partition: True
user-7: every event on one partition: True
user-9: every event on one partition: True
stats group read 6 events; user-7 in order: [41, 42, 43]
stats group again, from its committed offsets: 0 new events
emails group, a second group: 6 events
```

All of `user-7`'s events landed on one partition, so the `stats` group read them in the order they were produced.
Because the group committed each offset after handling the event, a second run of the same group finds nothing
new: it starts after the last committed offset. The `emails` group has no offsets yet, so it reads all six events
again, independently of `stats`.

## Practice and self-review
- Remove `'partitioner': 'murmur2_random'` and run again. Does each user still stay on one partition? Why might the
  partitions differ from a Java producer's?
- Commit with `asynchronous=True`, or turn `enable.auto.commit` back on, and stop the program between reading and
  committing. Which events are processed twice after a restart, and how would you make that harmless?
- Start three consumers in the `stats` group at once, then four. How many receive events, and why?
- Produce events with no key. What happens to their order across partitions?

## References
- [confluent-kafka Python client](https://docs.confluent.io/platform/current/clients/confluent-kafka-python/html/index.html)
- [librdkafka configuration properties](https://github.com/confluentinc/librdkafka/blob/master/CONFIGURATION.md)
- [Kafka consumer group design](https://kafka.apache.org/documentation/#intro_concepts_and_terms)
