## The wider ecosystem

- **Kafka Connect**: move data in and out with connectors, e.g. Debezium CDC from PostgreSQL and sinks to S3, Snowflake or Elasticsearch
- **Stream processing**: Kafka Streams (Java), Apache Flink, ksqlDB, Spark Structured Streaming
- **Managed**: Confluent Cloud, Amazon MSK, Azure Event Hubs (Kafka API), Google Managed Service for Apache Kafka; Redpanda is a Kafka-compatible alternative

## Try it on this project

**Project idea:** publish `LessonCompleted` events from the progress service, consume them in a stats service and stream them into Snowflake with the Snowflake Kafka connector for analytics dashboards.