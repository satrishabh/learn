**Baseline:** Apache Kafka 4.4 (KRaft mode; ZooKeeper support was removed in Kafka 4.0). **Prerequisites:** basic
command-line use, and Docker for the worked example.

## What you will learn
What Kafka stores and how: topics, partitions, offsets and keys. How brokers replicate data so it survives a
failure, and how consumer groups share the work of reading it. The next lesson, "Produce and consume events",
uses these ideas in code.

## Topics are logs, not queues
Kafka stores **events**: small records with a key, a value, a timestamp and optional headers. Events go into a
**topic**, such as `lesson-completed`. A topic is an **append-only log**: new events are added at the end, and
existing events are never changed.

Reading doesn't remove anything. Each reader keeps its own position, so the progress service's stats consumer
and an email consumer can both read every event, at their own pace. Events stay until **retention** removes
them: 7 days by default (`retention.ms`), or by size. With `cleanup.policy=compact`, Kafka keeps at least the
latest event for each key instead, which suits "current state" topics such as user profiles.

## Partitions, offsets and keys
A topic is split into **partitions**. Each partition is a separate ordered log, and each event in it gets a
sequential **offset**: 0, 1, 2 and so on. Partitions are how Kafka scales: different partitions can live on
different brokers and be read by different consumers in parallel.

The producer picks the partition from the **key**. Events with the same key always go to the same partition
(the default partitioner hashes the key), so they stay in order. Events without a key are spread across
partitions in batches.

Traps:
- **Order exists only within a partition.** Key by what must stay in order. Keying by `userId` keeps one learner's
  events in order; there is no order across learners.
- **Adding partitions later changes where keys go.** New events for a key can land in a different partition from
  its old ones. Choose the partition count up front, with room to grow.
- **A hot key** (one huge customer) puts all its load on one partition, and so on one consumer.

## Brokers, replication and KRaft
A Kafka cluster is a set of **brokers**. Each partition has a **replication factor**, typically 3: one replica is
the **leader**, which handles reads and writes, and the others are **followers** that copy it. Replicas that are
up to date form the **in-sync replica set** (ISR). If the leader's broker fails, an in-sync follower takes over.
Consumers only see an event once it has been copied to the in-sync replicas.

Cluster metadata (topics, partitions, leaders) is managed by **controllers** using Kafka's own Raft-based
protocol, **KRaft**. Older guides that start ZooKeeper first are out of date: Kafka 4.x can't use it.

## Consumer groups share the partitions
Consumers that share a `group.id` form a **consumer group**. Kafka assigns each partition to exactly one consumer
in the group, and the group commits its offsets back to Kafka, so a restarted consumer continues where the group
left off.
- More consumers spread the partitions out. More consumers than partitions leaves the extras idle, so the
  partition count caps a group's parallelism.
- A different group reads every event again, independently.
- When consumers join or leave, the group **rebalances** the partitions. "Delivery guarantees and schemas" covers
  what that means for processing.

**Share groups** (KIP-932, "queues for Kafka") let several consumers read one partition, queue style, with
per-event acknowledgement. They arrived as early access in Kafka 4.0, were a preview in 4.1, and became
production-ready in 4.2. Use them only when the order of events doesn't matter.

## Worked example
A tour with the command-line tools in the official Docker image. Each tool runs inside the container through
`docker exec`. Save as `tour.sh` and run `bash tour.sh`:

```bash
docker run -d --name kafka -p 9092:9092 apache/kafka:4.4.0 >/dev/null
until docker exec kafka /opt/kafka/bin/kafka-broker-api-versions.sh --bootstrap-server localhost:9092 >/dev/null 2>&1; do
  sleep 2    # wait until the broker answers
done
BIN=/opt/kafka/bin

docker exec kafka $BIN/kafka-topics.sh --bootstrap-server localhost:9092 --create --topic lesson-completed --partitions 3
docker exec kafka $BIN/kafka-topics.sh --bootstrap-server localhost:9092 --describe --topic lesson-completed

# Five events, as key:value
printf 'user-7:lesson-10\nuser-8:lesson-10\nuser-7:lesson-11\nuser-9:lesson-20\nuser-7:lesson-12\n' |
  docker exec -i kafka $BIN/kafka-console-producer.sh --bootstrap-server localhost:9092 --topic lesson-completed \
    --reader-property parse.key=true --reader-property key.separator=:

# Read them as the "stats" group, showing each event's partition and offset
docker exec kafka $BIN/kafka-console-consumer.sh --bootstrap-server localhost:9092 --topic lesson-completed \
  --group stats --from-beginning --timeout-ms 15000 \
  --formatter-property print.key=true --formatter-property print.partition=true \
  --formatter-property print.offset=true 2>/dev/null

docker exec kafka $BIN/kafka-consumer-groups.sh --bootstrap-server localhost:9092 --describe --group stats
```

After `Created topic lesson-completed.` and the topic description, the consumer and the group description print
(events from different partitions can come in another order):

```text
Partition:2	Offset:0	user-7	lesson-10
Partition:2	Offset:1	user-7	lesson-11
Partition:2	Offset:2	user-9	lesson-20
Partition:2	Offset:3	user-7	lesson-12
Partition:0	Offset:0	user-8	lesson-10

GROUP           TOPIC            PARTITION  CURRENT-OFFSET  LOG-END-OFFSET  LAG             CONSUMER-ID     HOST            CLIENT-ID
stats           lesson-completed 0          1               1               0               -               -               -
stats           lesson-completed 1          0               0               0               -               -               -
stats           lesson-completed 2          4               4               0               -               -               -
```

The partitions are the same on every machine: the Java producer that the console tool uses hashes each key with
murmur2, so `user-7` and `user-9` both land on partition 2 of three, and `user-8` on partition 0. The consumer
stops when no event arrives for 15 seconds; `2>/dev/null` hides its log, which ends with a `TimeoutException`
because that is how `--timeout-ms` ends it, not because anything failed. Remove the container with
`docker rm -f kafka`.

What to look for:
- `--describe` lists three partitions. On one broker each has `ReplicationFactor: 1`, and the same broker is
  leader and the only in-sync replica.
- In the consumer output, all three `user-7` events show the same partition, with increasing offsets, in the
  order they were sent. Events from different partitions may be interleaved.
- After the consumer exits, `kafka-consumer-groups.sh` shows, for each partition, the group's committed
  `CURRENT-OFFSET`, the `LOG-END-OFFSET`, and `LAG` = 0. Run the consumer again with `--group stats`: it prints
  nothing new, because the group's offsets have moved on.

## Practice and self-review
1. Run the consumer with `--group emails`. Why does it print all five events again?
2. Produce three more events, then describe the `stats` group before consuming. What does `LAG` show?
3. Increase the topic to 6 partitions with `--alter --partitions 6`. Why could `user-7`'s next events now be
   out of order with its earlier ones?
4. A topic has 4 partitions and its group has 6 consumers. How many consumers do work?
5. Explain why deleting events on read would break the email consumer.

## References
- [Apache Kafka: introduction](https://kafka.apache.org/documentation/#introduction)
- [Apache Kafka: quick start](https://kafka.apache.org/quickstart)
- [Apache Kafka: design (replication and the log)](https://kafka.apache.org/documentation/#design)
