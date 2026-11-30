## Core concepts

- **Topic**: a named, append-only log of events
- **Partition**: a topic is split into partitions for parallelism; order is guaranteed only within a partition
- **Key**: events with the same key go to the same partition (e.g. key by `userId`)
- **Consumer group**: partitions are divided among consumers in a group; add consumers to scale
- **Offset**: each consumer's position; events are kept based on retention, not deleted on read
- **Replication factor**: copies across brokers for durability

## Without ZooKeeper

Modern Kafka runs without ZooKeeper (**KRaft** mode).