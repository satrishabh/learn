**Baseline:** Snowflake as documented in December 2026. **Prerequisites:** "Databases, stages and loading data" in this topic. The examples use its `events_raw` table.

## What you will learn
When to use Dynamic Tables or Streams with Tasks, and how Time Travel and cloning make changes safe.

## Dynamic Tables: declare the result
A **Dynamic Table** is defined by a query. `TARGET_LAG` sets how stale it may be, and Snowflake refreshes it with the warehouse you name. When the query allows, refreshes are **incremental**, processing only changed rows; otherwise they are full. `TARGET_LAG = DOWNSTREAM` refreshes only when dependent tables need fresh data, so you can chain Dynamic Tables without writing a scheduler. Use them by default for SQL transformations.

## Streams and Tasks: control each step
A **stream** tracks changes to a table since it was last consumed, with metadata columns such as `METADATA$ACTION`. It stores an offset, not a copy. When a DML statement reads the stream and commits, the offset advances, so each change is processed once.

A **task** runs SQL or a stored procedure on a schedule or after another task. `WHEN SYSTEM$STREAM_HAS_DATA(...)` skips runs when the stream is empty, so the warehouse stays off. Tasks start suspended until you resume them. Choose streams and tasks for procedural logic or exact control over each step.

## Time Travel and zero-copy cloning
**Time Travel** queries or restores data as it was earlier, within the retention period: 1 day by default, up to 90 days on Enterprise Edition. A **zero-copy clone** shares the original's storage, so it is fast and you pay only for data that later changes.

## Worked example
```sql
USE SCHEMA learn.public;

CREATE OR REPLACE DYNAMIC TABLE topic_stats
  TARGET_LAG = '5 minutes'
  WAREHOUSE = learn_wh
AS
SELECT payload:topic::STRING AS topic, COUNT(*) AS completions
FROM events_raw
WHERE payload:event::STRING = 'lesson_complete'
GROUP BY 1;

CREATE OR REPLACE STREAM events_stream ON TABLE events_raw;
CREATE OR REPLACE TABLE completions (user_id STRING, topic STRING, loaded_at TIMESTAMP_LTZ);

CREATE OR REPLACE TASK load_completions
  WAREHOUSE = learn_wh
  SCHEDULE = '5 MINUTES'
  WHEN SYSTEM$STREAM_HAS_DATA('events_stream')
AS
  INSERT INTO completions
  SELECT payload:user_id::STRING, payload:topic::STRING, loaded_at
  FROM events_stream
  WHERE METADATA$ACTION = 'INSERT'
    AND payload:event::STRING = 'lesson_complete';

ALTER TASK load_completions RESUME;
SHOW DYNAMIC TABLES LIKE 'topic_stats';
CREATE TABLE completions_dev CLONE completions;
```

`SHOW DYNAMIC TABLES` reports the target lag and the refresh mode Snowflake chose, with `refresh_mode_reason` explaining it: `ADAPTIVE` or `INCREMENTAL` when refreshes process only changed rows, `FULL` when they recompute the whole table. After new files load, the task's next run copies only new completion events, leaving the stream empty.

## Practice and self-review
1. Insert a test event, run `EXECUTE TASK load_completions`, then check that `events_stream` returns no rows.
2. Delete rows from `completions_dev`, then run `SELECT * FROM completions_dev BEFORE(STATEMENT => LAST_QUERY_ID())` to
   see them again. Why would `AT(OFFSET => -300)` fail if you created the clone less than five minutes ago?
3. Explain why a task without a `WHEN` condition can cost more.

## References
- [Snowflake: Dynamic Tables](https://docs.snowflake.com/en/user-guide/dynamic-tables-about)
- [Snowflake: streams](https://docs.snowflake.com/en/user-guide/streams-intro)
- [Snowflake: tasks](https://docs.snowflake.com/en/user-guide/tasks-intro)
