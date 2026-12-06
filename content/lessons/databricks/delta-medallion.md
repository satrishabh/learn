**Baseline:** Databricks with Unity Catalog, as documented in December 2026; Delta Lake as the default table format, liquid clustering, generally available for Delta tables on Databricks Runtime 15.4 LTS or later. **Prerequisites:** "Apache Spark DataFrames" in this topic, and SQL window functions.

## What you will learn
What Delta Lake adds to Parquet files, how to organize Bronze, Silver and Gold tables, and how to use MERGE, history and time travel.

## What Delta Lake adds
A Delta table is a folder of Parquet files plus a **transaction log** in `_delta_log`. Each write adds a commit listing the files added and removed, and readers use the log to find the current files. That gives you:

- **ACID transactions**: a failed job leaves no half-written data.
- **Schema enforcement**: writes with wrong columns or types are rejected unless you evolve the schema.
- **UPDATE, DELETE and MERGE** on files that are never edited in place.
- **Time travel**: old files stay until `VACUUM` removes them, so earlier versions stay queryable.

Delta is the default table format on Databricks.

## The medallion layers
- **Bronze**: raw data as it arrived, plus ingestion metadata.
- **Silver**: cleaned, deduplicated, typed records, one row per real event.
- **Gold**: business aggregates for dashboards and ML features.

Each layer reads the one before it. When a cleaning rule changes, you rebuild Silver and Gold from Bronze without touching the source system. "Structured Streaming and Auto Loader" shows how to fill Bronze incrementally.

## Worked example
The source is `main.bronze.events`, the Bronze table that "Structured Streaming and Auto Loader" fills. Auto Loader
infers a JSON timestamp as a string unless a schema hint says otherwise, so the MERGE casts it. Any Bronze table with these columns works.

```sql
CREATE SCHEMA IF NOT EXISTS main.silver;
CREATE SCHEMA IF NOT EXISTS main.gold;

CREATE TABLE IF NOT EXISTS main.silver.events (
  event_id STRING, user_id STRING, topic STRING, event STRING, event_ts TIMESTAMP
) CLUSTER BY (user_id);

MERGE INTO main.silver.events AS t
USING (
  SELECT event_id, user_id, topic, event, CAST(event_ts AS TIMESTAMP) AS event_ts
  FROM main.bronze.events
  WHERE user_id IS NOT NULL
  QUALIFY ROW_NUMBER() OVER (PARTITION BY event_id ORDER BY event_ts DESC) = 1
) AS s
ON t.event_id = s.event_id
WHEN MATCHED THEN UPDATE SET *
WHEN NOT MATCHED THEN INSERT *;

CREATE OR REPLACE TABLE main.gold.daily_completions AS
SELECT topic, DATE(event_ts) AS day, COUNT(*) AS completions
FROM main.silver.events
WHERE event = 'lesson_complete'
GROUP BY topic, DATE(event_ts);

OPTIMIZE main.silver.events;
DESCRIBE HISTORY main.silver.events;
SELECT COUNT(*) FROM main.silver.events VERSION AS OF 0;
```

`DESCRIBE HISTORY` lists one row per commit, newest first: `OPTIMIZE`, `MERGE`, `CREATE TABLE`. On a Unity Catalog managed table, predictive optimization (on by default) may add its own maintenance commits between them. Version 0 is the empty table, so the last query returns 0. Run the MERGE again and the row count does not change, because matching events are updated, not inserted twice. A failed job is therefore safe to retry.

`CLUSTER BY` turns on **liquid clustering**, grouping rows by `user_id` so filters on it read fewer files. `OPTIMIZE` compacts small files and applies the clustering. Older tables use `ZORDER BY` instead; a table uses one or the other.

## Practice and self-review
1. Append a DataFrame with an extra column to Silver. What error do you get, and why is it useful?
2. Delete rows by mistake, then run `RESTORE TABLE main.silver.events TO VERSION AS OF 1`.
3. Assign a layer to: raw clickstream JSON, deduplicated events, daily active learners per topic.

## References
- [Databricks: Delta Lake](https://docs.databricks.com/aws/en/delta/)
- [Delta Lake documentation](https://docs.delta.io/latest/index.html)
