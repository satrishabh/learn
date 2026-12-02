**Baseline:** Databricks with Unity Catalog, on Databricks Runtime with Apache Spark 4 or serverless compute, as
documented in December 2026. Pipelines use the `pyspark.pipelines` Python API. **Prerequisites:** "Delta Lake and
the medallion architecture" and "Unity Catalog, workflows and ML" in this topic.

## What you will learn
How Structured Streaming processes data incrementally, what a checkpoint guarantees and what it doesn't, how
Auto Loader ingests files and copes with schema changes, and how watermarks keep state bounded. Then how a
declarative pipeline expresses the same flow with data-quality rules.

## The model: a table that keeps growing
Structured Streaming treats a stream as a table with rows always being appended. You write an ordinary
DataFrame query, and Spark runs it again and again on just the new rows, in **micro-batches**.

The **trigger** sets when a micro-batch runs:
- No trigger: the next micro-batch starts as soon as the previous one finishes. The cluster never stops.
- `processingTime="1 minute"`: one micro-batch per interval.
- `availableNow=True`: process everything that has arrived, possibly in several batches, then stop. Schedule it
  as a job to get streaming's bookkeeping at batch cost. It replaces the deprecated `once=True`, and it is the
  recommended trigger on serverless compute, which doesn't support the continuously running triggers.

## Checkpoints and exactly-once
Each streaming query has its own **checkpoint location**. It stores the source offsets of every micro-batch and
any state (running counts, deduplication keys). After a crash or restart, the query resumes from the
checkpoint and replays an unfinished batch.

End-to-end exactly-once needs three things: a replayable source, the checkpoint, and an **idempotent sink**. The
Delta sink records each micro-batch's ID in the table's transaction log, so a replayed batch is not written
twice. The traps:
- **Never share a checkpoint** between two queries, and never delete one to "fix" a stream. Without it the
  query starts again from the beginning, or from the latest data, depending on the source.
- **`foreachBatch` is at-least-once.** If you write inside it, make the write idempotent: a `MERGE` keyed on the
  event ID, or the Delta options `txnAppId` and `txnVersion` (bound to the batch ID).
- Changing a stateful query, such as its grouping keys, can make the old checkpoint unusable. Plan a new
  checkpoint and a backfill.

## Auto Loader: incremental file ingestion
Auto Loader is the `cloudFiles` source. It discovers new files in cloud storage or a volume, and records each one
in the checkpoint, so every file is ingested exactly once, even across millions of files.

Schema handling is the part to understand:
- `cloudFiles.schemaLocation` stores the inferred schema and its history. It is required for inference.
- For JSON, Auto Loader infers **every column as a string** unless you set `cloudFiles.inferColumnTypes` to `true`.
- The default `cloudFiles.schemaEvolutionMode` is `addNewColumns` when you don't provide a schema. When a new
  column appears, the stream **fails on purpose** with an `UnknownFieldException` after updating the schema.
  Restart it (a job retry does this) and it continues with the new column.
- Values that don't fit the schema, such as a string in a number column, land in the `_rescued_data` column
  instead of being lost.

## Watermarks and declarative pipelines
Deduplication and windowed aggregations keep **state**. Without a limit, state grows for ever. A **watermark**
such as `withWatermark("event_ts", "1 hour")` tells Spark how late data may arrive, so it can drop older state.
`dropDuplicatesWithinWatermark(["event_id"])` removes duplicates that arrive within that window. Records later
than the watermark may be dropped, so choose the delay from real lateness, not hope.

**Lakeflow declarative pipelines** (formerly Delta Live Tables, now built on Apache Spark Declarative
Pipelines) let you declare the tables and leave orchestration, checkpoints and
retries to Databricks. `@dp.table` over a streaming read creates a streaming table, and expectations record or
drop bad rows:

```python
from pyspark import pipelines as dp

@dp.table()
@dp.expect_or_drop("valid_user", "user_id IS NOT NULL")
def silver_events():
    return spark.readStream.table("bronze_events")
```

## Worked example
Bronze and Silver for the progress service's events, as two `availableNow` streams in a scheduled job. This is
a walkthrough: it needs a Databricks workspace with a `main` catalog and the volumes shown.

```python
from pyspark.sql import functions as F

RAW = "/Volumes/main/raw/landing/events"
META = "/Volumes/main/meta/streaming"

# 1. Bronze: Auto Loader ingests each new JSON file once
bronze = (spark.readStream
    .format("cloudFiles")
    .option("cloudFiles.format", "json")
    .option("cloudFiles.schemaLocation", f"{META}/schemas/events")
    .option("cloudFiles.inferColumnTypes", "true")
    .load(RAW)
    .withColumn("source_file", F.col("_metadata.file_path"))
    .withColumn("ingested_at", F.current_timestamp()))

(bronze.writeStream
    .option("checkpointLocation", f"{META}/checkpoints/bronze_events")
    .trigger(availableNow=True)
    .toTable("main.bronze.events")
    .awaitTermination())

# 2. Silver: typed and deduplicated, with state kept for 1 hour of event time
silver = (spark.readStream.table("main.bronze.events")
    .filter(F.col("user_id").isNotNull())
    .withColumn("event_ts", F.col("event_ts").cast("timestamp"))
    .withWatermark("event_ts", "1 hour")
    .dropDuplicatesWithinWatermark(["event_id"])
    .select("event_id", "user_id", "topic", "event", "event_ts"))

(silver.writeStream
    .option("checkpointLocation", f"{META}/checkpoints/silver_events")
    .trigger(availableNow=True)
    .toTable("main.silver.events_stream")
    .awaitTermination())
```

What to check after the first run:
- `DESCRIBE HISTORY main.bronze.events` shows `STREAMING UPDATE` commits.
- Run the job again with no new files. Both streams finish quickly and add no rows, because the checkpoints
  already hold every file and offset.
- Drop a file with an extra field into the landing folder. The bronze stream fails once with
  `UnknownFieldException`; the retry picks up the new column.

## Practice and self-review
1. Why does `awaitTermination()` matter here, given that silver reads what bronze writes?
2. Delete the bronze checkpoint and rerun. What happens to `main.bronze.events`, and why?
3. A duplicate event arrives 3 hours late. Is it removed? How would you guarantee it, and at what cost?
4. Rewrite both steps as a declarative pipeline with `@dp.table` and one expectation each.

## References
- [Databricks: Structured Streaming concepts](https://docs.databricks.com/aws/en/structured-streaming/concepts)
- [Databricks: Auto Loader schema inference and evolution](https://docs.databricks.com/aws/en/ingestion/cloud-object-storage/auto-loader/schema)
- [Databricks: develop pipeline code with Python](https://docs.databricks.com/aws/en/ldp/developer/python-dev)
- [Apache Spark: Structured Streaming programming guide](https://spark.apache.org/docs/latest/streaming/index.html)
