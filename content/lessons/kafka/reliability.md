**Baseline:** Apache Kafka 4.4 brokers and the Java client `kafka-clients` 4.4. **Prerequisites:** "Topics,
partitions and consumer groups" and "Produce and consume events" in this topic.

## What you will learn
Where events can be lost or duplicated, and the settings that close each gap. What "exactly-once" really
covers, how rebalancing causes duplicates, and how schemas and dead-letter topics contain bad events.

## Durable writes: producer and topic together
The producer's defaults are already safe: `acks=all` and `enable.idempotence=true`.
- **`acks=all`**: the leader replies only when every in-sync replica has the event.
- **Idempotence**: the producer numbers its batches, and the broker discards a batch it has already written. A
  network retry can no longer create a duplicate, and order within a partition is kept. Setting a conflicting
  option (such as `acks=1`) silently turns idempotence off.
- **Retries** continue until `delivery.timeout.ms` (2 minutes). After that, `send()` reports a failure through
  its callback or future. If your code ignores it, the event is lost: log it, alert, or stop.

The topic has to match. `acks=all` waits only for the replicas currently in sync, and if that set shrinks to the
leader alone, "all" means one copy. So create important topics with `--replication-factor 3` and
`--config min.insync.replicas=2` (the default is 1). With two of three replicas down, writes now fail with
`NotEnoughReplicas` instead of quietly risking data. Keep
`unclean.leader.election.enable=false` (the default), so an out-of-date replica never becomes leader.

## Consuming: when the offset is committed decides the guarantee
- **At-most-once**: commit, then process. A crash after the commit loses the event.
- **At-least-once**: process, then commit. A crash before the commit means the event is processed again.

The default, `enable.auto.commit=true`, commits every 5 seconds inside `poll()`, covering records returned by
earlier polls. That is at-least-once if you finish processing each batch before polling again, and it can lose
events if you hand records to another thread. In practice: choose at-least-once and make processing
**idempotent**, for example by upserting on the event's ID, so a repeat does no harm.

**Rebalances** are the usual source of repeats. When a consumer joins, leaves or stalls, its partitions move,
and work processed but not yet committed is redone by the new owner. A consumer that doesn't call `poll()`
within `max.poll.interval.ms` (5 minutes) is considered failed, so keep batches short. Kafka 4.0 made the new
rebalance protocol (KIP-848) generally available; clients opt in with `group.protocol=consumer`. The broker then
computes assignments and moves only the partitions that change, instead of pausing the whole group.

## Exactly-once with transactions
A **transactional producer** writes to several partitions and commits the consumer's offsets in one atomic
transaction. Either the output events and the new offsets all become visible, or none do. Its
`transactional.id` must stay the same across restarts: `initTransactions()` then fences any older "zombie"
instance with that ID.

Two traps. Downstream consumers must set `isolation.level=read_committed`; the default, `read_uncommitted`,
also returns events from aborted transactions. And the guarantee covers only reads and writes **inside Kafka**.
Sending an email or writing to PostgreSQL inside the loop can still happen twice, so those need idempotency.
Kafka Streams does all of this for you with `processing.guarantee=exactly_once_v2`.

## Schemas and dead-letter topics
Kafka stores bytes and never checks their format. A **schema registry** (such as Confluent Schema Registry or
Apicurio; neither is part of Apache Kafka) stores Avro, Protobuf or JSON Schema definitions, and rejects an
incompatible new version when a producer registers it. Under **backward** compatibility, consumers on the new
schema can still read old events: add fields with defaults, and never rename a field or change its type.

A **poison event** that always fails blocks its partition, because offsets advance in order. After a few
retries, write it to a **dead-letter topic** (`lesson-completed.dlq`) with the error in headers, and move on.

## The service loop
A consume-transform-produce loop for the stats service: it reads `lesson-completed` and writes `lesson-stats`
with exactly-once semantics inside Kafka. It runs until stopped; the worked example below runs one batch of it
and shows what readers see.

```java
import java.time.Duration;
import java.util.*;
import org.apache.kafka.clients.consumer.*;
import org.apache.kafka.clients.producer.*;
import org.apache.kafka.common.KafkaException;
import org.apache.kafka.common.TopicPartition;
import org.apache.kafka.common.errors.*;
import org.apache.kafka.common.serialization.*;

public class StatsTransformer {
    public static void main(String[] args) {
        Properties c = new Properties();
        c.put(ConsumerConfig.BOOTSTRAP_SERVERS_CONFIG, "localhost:9092");
        c.put(ConsumerConfig.GROUP_ID_CONFIG, "stats");
        c.put(ConsumerConfig.GROUP_PROTOCOL_CONFIG, "consumer");      // KIP-848 rebalance protocol
        c.put(ConsumerConfig.ENABLE_AUTO_COMMIT_CONFIG, false);       // offsets go in the transaction
        c.put(ConsumerConfig.ISOLATION_LEVEL_CONFIG, "read_committed");
        c.put(ConsumerConfig.AUTO_OFFSET_RESET_CONFIG, "earliest");
        c.put(ConsumerConfig.KEY_DESERIALIZER_CLASS_CONFIG, StringDeserializer.class);
        c.put(ConsumerConfig.VALUE_DESERIALIZER_CLASS_CONFIG, StringDeserializer.class);

        Properties p = new Properties();
        p.put(ProducerConfig.BOOTSTRAP_SERVERS_CONFIG, "localhost:9092");
        p.put(ProducerConfig.TRANSACTIONAL_ID_CONFIG, "stats-transformer-1"); // implies idempotence
        p.put(ProducerConfig.KEY_SERIALIZER_CLASS_CONFIG, StringSerializer.class);
        p.put(ProducerConfig.VALUE_SERIALIZER_CLASS_CONFIG, StringSerializer.class);

        try (KafkaConsumer<String, String> consumer = new KafkaConsumer<>(c);
             KafkaProducer<String, String> producer = new KafkaProducer<>(p)) {
            producer.initTransactions();          // fences any older instance with this id
            consumer.subscribe(List.of("lesson-completed"));

            while (true) {
                ConsumerRecords<String, String> records = consumer.poll(Duration.ofSeconds(1));
                if (records.isEmpty()) continue;

                producer.beginTransaction();
                try {
                    Map<TopicPartition, OffsetAndMetadata> next = new HashMap<>();
                    for (ConsumerRecord<String, String> r : records) {
                        producer.send(new ProducerRecord<>("lesson-stats", r.key(), "completed " + r.value()));
                        next.put(new TopicPartition(r.topic(), r.partition()), new OffsetAndMetadata(r.offset() + 1));
                    }
                    producer.sendOffsetsToTransaction(next, consumer.groupMetadata());
                    producer.commitTransaction();     // output and offsets commit together
                } catch (ProducerFencedException | OutOfOrderSequenceException | AuthorizationException e) {
                    throw e;                          // fatal, e.g. a newer instance owns this id: stop
                } catch (KafkaException e) {
                    producer.abortTransaction();      // discard the output; offsets stay uncommitted
                    throw e;                          // restart and re-read from the committed offsets
                }
            }
        }
    }
}
```

Read it in this order:
- Auto-commit is off, because offsets are committed by `sendOffsetsToTransaction`, as part of the transaction.
- If the process crashes mid-batch, its open transaction never commits: it is aborted when the restarted
  instance calls `initTransactions()`, or when it times out. On restart, the group resumes from the last
  committed offsets and the batch is redone, while `read_committed` readers of `lesson-stats` never saw the
  aborted output.
- A second copy started with the same `transactional.id` fences this one, whose next call fails with
  `ProducerFencedException`. That is how zombies are stopped.

## Worked example
This runs one batch of the loop above against a real broker, then aborts a second transaction on purpose, and
shows what each kind of reader sees. Start a single-node broker with
`docker run -d --name kafka -p 9092:9092 apache/kafka:4.4.0`, then save as `ExactlyOnceDemo.java`:

```java
import java.time.Duration;
import java.util.*;
import org.apache.kafka.clients.admin.*;
import org.apache.kafka.clients.consumer.*;
import org.apache.kafka.clients.producer.*;
import org.apache.kafka.common.TopicPartition;
import org.apache.kafka.common.serialization.*;

public class ExactlyOnceDemo {
    static final String BROKER = "localhost:9092";

    public static void main(String[] args) throws Exception {
        try (Admin admin = Admin.create(Map.of(AdminClientConfig.BOOTSTRAP_SERVERS_CONFIG, BROKER))) {
            admin.createTopics(List.of(new NewTopic("lesson-completed", 1, (short) 1),
                                       new NewTopic("lesson-stats", 1, (short) 1))).all().get();
        }

        // 1. Three input events from an ordinary (idempotent) producer.
        try (var input = new KafkaProducer<String, String>(producerProps(null))) {
            for (String lesson : List.of("kafka-basics", "consumer-groups", "transactions")) {
                input.send(new ProducerRecord<>("lesson-completed", "asha", lesson)).get();
            }
        }

        try (var consumer = new KafkaConsumer<String, String>(consumerProps("stats", "read_committed"));
             var producer = new KafkaProducer<String, String>(producerProps("stats-transformer-1"))) {
            producer.initTransactions();
            consumer.subscribe(List.of("lesson-completed"));

            // 2. One batch: read, transform, write, and commit the input offsets in the same transaction.
            List<ConsumerRecord<String, String>> batch = new ArrayList<>();
            while (batch.size() < 3) consumer.poll(Duration.ofMillis(500)).forEach(batch::add);
            producer.beginTransaction();
            Map<TopicPartition, OffsetAndMetadata> next = new HashMap<>();
            for (var r : batch) {
                producer.send(new ProducerRecord<>("lesson-stats", r.key(), "completed " + r.value()));
                next.put(new TopicPartition(r.topic(), r.partition()), new OffsetAndMetadata(r.offset() + 1));
            }
            producer.sendOffsetsToTransaction(next, consumer.groupMetadata());
            producer.commitTransaction();
            System.out.println("committed: " + batch.size() + " results, input offset " + next.values().iterator().next().offset());

            // 3. A second transaction fails half-way: its result reaches the log, then the transaction is aborted.
            producer.beginTransaction();
            producer.send(new ProducerRecord<>("lesson-stats", "asha", "completed half-done")).get();
            producer.abortTransaction();
            System.out.println("aborted: 1 result");
        }

        // 4. What each kind of reader sees in lesson-stats.
        for (String isolation : List.of("read_committed", "read_uncommitted")) {
            System.out.println(isolation + ": " + readAll(new TopicPartition("lesson-stats", 0), isolation));
        }
    }

    // Reads a partition from the start to its end offset. With read_committed, the end offset is the last stable
    // offset, and records from aborted transactions are skipped.
    static List<String> readAll(TopicPartition tp, String isolation) {
        try (var reader = new KafkaConsumer<String, String>(consumerProps(null, isolation))) {
            reader.assign(List.of(tp));
            reader.seekToBeginning(List.of(tp));
            long end = reader.endOffsets(List.of(tp)).get(tp);
            List<String> values = new ArrayList<>();
            while (reader.position(tp) < end) {
                reader.poll(Duration.ofMillis(500)).forEach(r -> values.add(r.value()));
            }
            return values;
        }
    }

    static Properties consumerProps(String group, String isolation) {
        Properties c = new Properties();
        c.put(ConsumerConfig.BOOTSTRAP_SERVERS_CONFIG, BROKER);
        if (group != null) {
            c.put(ConsumerConfig.GROUP_ID_CONFIG, group);
            c.put(ConsumerConfig.GROUP_PROTOCOL_CONFIG, "consumer");  // KIP-848 rebalance protocol
        }
        c.put(ConsumerConfig.ENABLE_AUTO_COMMIT_CONFIG, false);       // offsets go in the transaction
        c.put(ConsumerConfig.ISOLATION_LEVEL_CONFIG, isolation);
        c.put(ConsumerConfig.AUTO_OFFSET_RESET_CONFIG, "earliest");
        c.put(ConsumerConfig.KEY_DESERIALIZER_CLASS_CONFIG, StringDeserializer.class);
        c.put(ConsumerConfig.VALUE_DESERIALIZER_CLASS_CONFIG, StringDeserializer.class);
        return c;
    }

    static Properties producerProps(String transactionalId) {
        Properties p = new Properties();
        p.put(ProducerConfig.BOOTSTRAP_SERVERS_CONFIG, BROKER);
        if (transactionalId != null) p.put(ProducerConfig.TRANSACTIONAL_ID_CONFIG, transactionalId); // implies idempotence
        p.put(ProducerConfig.KEY_SERIALIZER_CLASS_CONFIG, StringSerializer.class);
        p.put(ProducerConfig.VALUE_SERIALIZER_CLASS_CONFIG, StringSerializer.class);
        return p;
    }
}
```

Compile and run it with `kafka-clients` 4.4 and its dependencies on the class path. Expected output:

```text
committed: 3 results, input offset 3
aborted: 1 result
read_committed: [completed kafka-basics, completed consumer-groups, completed transactions]
read_uncommitted: [completed kafka-basics, completed consumer-groups, completed transactions, completed half-done]
```

The aborted result really is in the log: a `read_uncommitted` reader sees it. A `read_committed` reader skips it,
and stops at the last stable offset, so it never sees output from a transaction that hasn't finished. The input
offset committed with the transaction is 3, so after a restart the group starts after the three events it
has already turned into results.

## Practice and self-review
1. With `replication-factor 3` and `min.insync.replicas=2`, how many brokers can fail before writes stop? Before
   data is lost?
2. Add `acks=1` to a producer that doesn't set `enable.idempotence`. What changes, and why is it silent?
3. A consumer takes 8 minutes per batch. What happens to the group, and what are two fixes?
4. Downstream, a consumer of `lesson-stats` sees events from aborted transactions. Which setting is wrong?
5. Is a version 2 schema that renames `lessonId` to `lesson_id` backward compatible? What would you do instead?

## References
- [Apache Kafka: message delivery semantics](https://kafka.apache.org/documentation/#semantics)
- [Apache Kafka: producer configs](https://kafka.apache.org/documentation/#producerconfigs)
- [Apache Kafka: consumer rebalance protocol](https://kafka.apache.org/documentation/#consumer_rebalance_protocol)
- [Confluent: schema evolution and compatibility](https://docs.confluent.io/platform/current/schema-registry/fundamentals/schema-evolution.html)
