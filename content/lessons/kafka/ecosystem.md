**Baseline:** Apache Kafka 4.4 (Kafka Connect and Kafka Streams 4.4), Debezium 3.7 for change data capture.
**Prerequisites:** every earlier lesson in this topic, especially "Delivery guarantees and schemas".

## What you will learn
How data gets into and out of Kafka without custom code (Kafka Connect), how to process streams (Kafka Streams,
Flink and others), and how to choose between running Kafka yourself and a managed service. The running example
turns the progress service's database changes into events, and counts completions per lesson.

## Kafka Connect: integration as configuration
Kafka Connect runs **connectors**: **source** connectors read an external system into topics, and **sink**
connectors write topics out. You write configuration, not code.

- **Workers** run in **distributed mode** as a cluster. Connector configs, offsets and status are stored in
  Kafka topics, so a failed worker's **tasks** move to another worker.
- **Converters** turn records into bytes (JSON, Avro or Protobuf, the last two with a schema registry).
  **Single message transforms** (SMTs) make small per-record changes, such as renaming a field or routing to
  another topic. Anything heavier belongs in a stream processor.
- You manage connectors through a REST API on port 8083: `PUT /connectors/<name>/config` creates or updates one.
- Sink connectors can send records they fail to process to a dead-letter topic with
  `errors.tolerance=all` and `errors.deadletterqueue.topic.name`.

**Change data capture** (CDC) is the classic source. Debezium's PostgreSQL connector reads the write-ahead log
through logical decoding (the database needs `wal_level=logical`), and emits one event per inserted, updated or
deleted row, to a topic named `<topic.prefix>.<schema>.<table>`:

```json
{
  "connector.class": "io.debezium.connector.postgresql.PostgresConnector",
  "database.hostname": "progress-db",
  "database.port": "5432",
  "database.user": "debezium",
  "database.password": "${file:/opt/secrets/progress-db.properties:password}",
  "database.dbname": "progress",
  "topic.prefix": "progress",
  "plugin.name": "pgoutput",
  "slot.name": "debezium_progress",
  "publication.autocreate.mode": "filtered",
  "table.include.list": "public.lesson_completions"
}
```

Set `plugin.name` to `pgoutput`, which is built into PostgreSQL; the default, `decoderbufs`, needs a server
extension. The `${file:...}` placeholder needs the worker's `FileConfigProvider`, so the password never appears
in the REST API. The trap: a replication slot keeps WAL on the database until the connector reads it. A stopped
connector can fill the database's disk, so monitor slot lag and drop slots you no longer use.

CDC beats "write to the database, then publish an event" in application code, which loses events when the
service crashes between the two steps.

## Stream processing: choosing an engine
| Engine | Runs as | Good fit |
|---|---|---|
| **Kafka Streams** | A Java library inside your own service | Per-key transforms, joins and aggregations, Kafka to Kafka |
| **Apache Flink** | Its own cluster or a managed service | Large state, event-time windows, SQL, many sources and sinks |
| **Spark Structured Streaming** | Spark jobs, such as on Databricks | Streams that land in a lakehouse |
| **ksqlDB** | Confluent servers (source-available licence) | SQL over topics, for Confluent users |

Kafka Streams needs no extra cluster: you scale by running more instances, up to one per input partition. State
(counts, joins) lives in local **state stores**, backed up to **changelog topics** in Kafka, so a restarted
instance rebuilds it. With `processing.guarantee=exactly_once_v2` it uses transactions, as in the previous lesson.

## Managed Kafka and compatible services
- **Confluent Cloud**: Kafka from its original creators, plus managed connectors, Flink and schema registry.
- **Amazon MSK**: Kafka clusters in your AWS account, with provisioned and serverless options and MSK Connect.
- **Google Cloud Managed Service for Apache Kafka** and **Aiven**: managed open-source Kafka.
- **Azure Event Hubs** and **Redpanda** speak the Kafka protocol but are different implementations. Most clients
  work unchanged, but test the features you rely on (transactions, compaction, Connect) before committing.

Self-managing Kafka means patching, rebalancing partitions across brokers, and watching disks and lag. A managed
service is usually cheaper than the engineers' time unless you run Kafka at a large scale.

## The Streams service
A Kafka Streams service that counts completions per lesson. It runs against a broker until stopped; the worked
example below tests the same topology without one.

```java
import java.util.Properties;
import org.apache.kafka.common.serialization.Serdes;
import org.apache.kafka.streams.KafkaStreams;
import org.apache.kafka.streams.StreamsBuilder;
import org.apache.kafka.streams.StreamsConfig;
import org.apache.kafka.streams.Topology;
import org.apache.kafka.streams.kstream.Consumed;
import org.apache.kafka.streams.kstream.Grouped;
import org.apache.kafka.streams.kstream.Materialized;
import org.apache.kafka.streams.kstream.Produced;

public class LessonCounts {
    public static void main(String[] args) {
        StreamsBuilder builder = new StreamsBuilder();
        builder.stream("lesson-completed", Consumed.with(Serdes.String(), Serdes.String()))
               .selectKey((userId, lessonId) -> lessonId)           // re-key: user -> lesson
               .groupByKey(Grouped.with(Serdes.String(), Serdes.String()))
               .count(Materialized.as("completions-per-lesson"))   // a state store
               .toStream()
               .to("lesson-completion-counts", Produced.with(Serdes.String(), Serdes.Long()));
        Topology topology = builder.build();
        System.out.println(topology.describe());

        Properties props = new Properties();
        props.put(StreamsConfig.APPLICATION_ID_CONFIG, "lesson-counts");   // group id and topic prefix
        props.put(StreamsConfig.BOOTSTRAP_SERVERS_CONFIG, "localhost:9092");
        props.put(StreamsConfig.PROCESSING_GUARANTEE_CONFIG, StreamsConfig.EXACTLY_ONCE_V2);

        KafkaStreams streams = new KafkaStreams(topology, props);
        Runtime.getRuntime().addShutdownHook(new Thread(streams::close));
        streams.start();
    }
}
```

How it works:
- `selectKey` changes the key from the user to the lesson, so Kafka Streams writes a **repartition topic**,
  `lesson-counts-...-repartition`, to bring each lesson's events to one task. Printing `topology.describe()` shows
  the two sub-topologies on either side of it.
- `count` keeps a running total in the state store `completions-per-lesson`, backed by the changelog topic
  `lesson-counts-completions-per-lesson-changelog`.
- Each update is written to `lesson-completion-counts`, keyed by lesson. Read it with a console consumer and a
  `LongDeserializer` for the values.
- `application.id` is also the consumer group ID and the prefix of the internal topics. Changing it starts the
  application from scratch.

## Worked example
`TopologyTestDriver`, from `kafka-streams-test-utils`, runs a topology in memory, one record at a time, with no
broker: the usual way to unit-test a Streams application. It also creates the repartition topic and the state
store for you. Save as `LessonCountsTest.java`, with `kafka-streams` and `kafka-streams-test-utils` 4.4 on the
class path:

```java
import java.util.Properties;
import org.apache.kafka.common.serialization.LongDeserializer;
import org.apache.kafka.common.serialization.Serdes;
import org.apache.kafka.common.serialization.StringDeserializer;
import org.apache.kafka.common.serialization.StringSerializer;
import org.apache.kafka.streams.KeyValue;
import org.apache.kafka.streams.StreamsBuilder;
import org.apache.kafka.streams.StreamsConfig;
import org.apache.kafka.streams.TestInputTopic;
import org.apache.kafka.streams.TestOutputTopic;
import org.apache.kafka.streams.Topology;
import org.apache.kafka.streams.TopologyTestDriver;
import org.apache.kafka.streams.kstream.Consumed;
import org.apache.kafka.streams.kstream.Grouped;
import org.apache.kafka.streams.kstream.Materialized;
import org.apache.kafka.streams.kstream.Produced;
import org.apache.kafka.streams.state.KeyValueStore;

public class LessonCountsTest {
    // The same topology as the service above.
    static Topology topology() {
        StreamsBuilder builder = new StreamsBuilder();
        builder.stream("lesson-completed", Consumed.with(Serdes.String(), Serdes.String()))
               .selectKey((userId, lessonId) -> lessonId)
               .groupByKey(Grouped.with(Serdes.String(), Serdes.String()))
               .count(Materialized.as("completions-per-lesson"))
               .toStream()
               .to("lesson-completion-counts", Produced.with(Serdes.String(), Serdes.Long()));
        return builder.build();
    }

    public static void main(String[] args) {
        Properties props = new Properties();
        props.put(StreamsConfig.APPLICATION_ID_CONFIG, "lesson-counts");
        props.put(StreamsConfig.BOOTSTRAP_SERVERS_CONFIG, "unused:9092");   // the driver never connects

        try (TopologyTestDriver driver = new TopologyTestDriver(topology(), props)) {
            TestInputTopic<String, String> completed = driver.createInputTopic(
                    "lesson-completed", new StringSerializer(), new StringSerializer());
            TestOutputTopic<String, Long> counts = driver.createOutputTopic(
                    "lesson-completion-counts", new StringDeserializer(), new LongDeserializer());

            completed.pipeInput("asha", "kafka-basics");
            completed.pipeInput("ravi", "kafka-basics");
            completed.pipeInput("asha", "transactions");
            completed.pipeInput("meera", "kafka-basics");

            for (KeyValue<String, Long> update : counts.readKeyValuesToList()) {
                System.out.println(update.key + " -> " + update.value);
            }
            KeyValueStore<String, Long> store = driver.getKeyValueStore("completions-per-lesson");
            System.out.println("store: kafka-basics=" + store.get("kafka-basics") + ", transactions=" + store.get("transactions"));
        }
    }
}
```

Expected output:

```text
kafka-basics -> 1
kafka-basics -> 2
transactions -> 1
kafka-basics -> 3
store: kafka-basics=3, transactions=1
```

Every input record produces an updated count for its lesson: the output topic is a changelog of the table, not one
final total. The re-key by lesson is why Ravi's and Meera's completions add to Asha's `kafka-basics` count. The test
reads the state store directly, which is how you check an aggregate without reading the output topic.

## Practice and self-review
1. Why does `selectKey` before `groupByKey` cost an extra topic? When can you avoid it?
2. The Debezium connector was stopped for a week. What happened on the database, and what do you check first?
3. Add a sink that writes `lesson-completion-counts` to Snowflake. Would you use Connect or Kafka Streams? Why?
4. Your team must choose between Amazon MSK and Confluent Cloud. List three questions that decide it.

## References
- [Apache Kafka: Kafka Connect](https://kafka.apache.org/documentation/#connect)
- [Apache Kafka: Kafka Streams](https://kafka.apache.org/documentation/streams/)
- [Debezium: PostgreSQL connector](https://debezium.io/documentation/reference/stable/connectors/postgresql.html)
