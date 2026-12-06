**Baseline:** BigQuery with GoogleSQL, and the `bq` tool from the current Google Cloud CLI. **Prerequisites:** the *Data and AI services* lesson, and SQL basics (`SELECT`, `GROUP BY`).

## What you will learn
You will learn how BigQuery runs and bills a query, check a query's cost before you run it, and design a partitioned, clustered table for `progress-service` events so that everyday queries read a small slice of it.

## How BigQuery runs and bills a query
BigQuery is serverless. You don't size a cluster: it spreads each query over **slots** (units of compute) that Google manages. Storage is **columnar**: each column is stored on its own, so a query reads only the columns it names.

There are two ways to pay for queries:
- **On-demand:** you pay for the bytes each query processes. There is a free monthly allowance.
- **Capacity (editions):** you buy slots in the Standard, Enterprise or Enterprise Plus edition, and queries share them.

With on-demand billing, the bytes processed are the sizes of the columns you read, across the partitions you can't skip. That leads to the classic traps:
- `SELECT *` reads every column. Name only the columns you need.
- On a table that isn't clustered, `LIMIT 10` doesn't reduce the bytes read. It only trims the result.
- To look at sample rows, use the console's **Preview** tab or `bq head`. Previews are free.
- A **dry run** (`bq query --dry_run`) validates a query and reports the bytes it would process, at no charge. `--maximum_bytes_billed` makes a query fail, without charge, if it would process more.

Storage is billed separately. A table or partition that hasn't been changed for 90 days moves to cheaper long-term storage automatically. Prices change, so check the BigQuery pricing page.

## Partitioning and clustering
A **partitioned** table is split into segments, usually by day. A query that filters on the partitioning column reads only the matching partitions, and a dry run shows that saving before you run.

- Partition by a `DATE` or `TIMESTAMP` column (truncated to hour, day, month or year), by ingestion time, or by integer ranges.
- `require_partition_filter = TRUE` rejects queries that don't filter on the partition column, so nobody scans years of data by accident.
- `partition_expiration_days` deletes old partitions for you.

A **clustered** table sorts data within storage blocks by up to four columns. Filters on those columns let BigQuery skip blocks. Order matters: put the column you filter on most first. Clustering gives no exact estimate before a query runs, but it often cuts the bytes billed.

A dataset's **location** (for example `US` or `EU`) is fixed when you create it, and one query can't join tables in different locations. Choose it deliberately.

For repeated aggregations, a **materialized view** stores the result and keeps it up to date. **BigQuery ML** trains models with SQL, for example `CREATE MODEL ... OPTIONS (model_type = 'logistic_reg', input_label_cols = ['completed'])`.

## Worked example
This walkthrough needs a Google Cloud project with the BigQuery API enabled (the free BigQuery sandbox is enough). It first compares two dry runs on a public dataset, then creates an events table and checks who is spending.

```bash
# 1. Two dry runs: the same rows, different columns
bq query --use_legacy_sql=false --dry_run \
  'SELECT name, SUM(number) AS total
   FROM `bigquery-public-data.usa_names.usa_1910_current`
   WHERE year >= 2000 GROUP BY name ORDER BY total DESC LIMIT 10'
bq query --use_legacy_sql=false --dry_run \
  'SELECT * FROM `bigquery-public-data.usa_names.usa_1910_current` LIMIT 10'

# 2. A dataset in the US multi-region, and a partitioned, clustered events table
bq mk --dataset --location=US learning
bq query --use_legacy_sql=false \
  'CREATE TABLE learning.lesson_events (
     event_ts TIMESTAMP, user_id STRING, lesson_id STRING, action STRING)
   PARTITION BY TIMESTAMP_TRUNC(event_ts, DAY)
   CLUSTER BY lesson_id, user_id
   OPTIONS (require_partition_filter = TRUE, partition_expiration_days = 400)'

# 3. Fails: no filter on event_ts
bq query --use_legacy_sql=false \
  'SELECT COUNT(*) FROM learning.lesson_events WHERE lesson_id = "pods-101"'

# 4. Who processed the most bytes this week?
bq query --use_legacy_sql=false \
  'SELECT user_email, SUM(total_bytes_billed) AS bytes_billed
   FROM `region-us`.INFORMATION_SCHEMA.JOBS
   WHERE creation_time >= TIMESTAMP_SUB(CURRENT_TIMESTAMP(), INTERVAL 7 DAY)
     AND job_type = "QUERY"
   GROUP BY user_email ORDER BY bytes_billed DESC'
```

What to look for:
1. Each dry run reports the bytes it would process. The `SELECT *` query reports more, even with `LIMIT 10`, because it reads the `state` and `gender` columns too.
2. The table is created empty. Its details show daily partitioning and the two clustering columns. In the sandbox, every table and partition expires after 60 days, so the 400-day setting only matters once billing is enabled.
3. The query is rejected, because it can't prune partitions. Add `AND event_ts >= TIMESTAMP_SUB(CURRENT_TIMESTAMP(), INTERVAL 7 DAY)` and it runs.
4. Lists the bytes billed per user. `INFORMATION_SCHEMA.JOBS` keeps 180 days of history.

Dry runs and empty tables cost nothing. Clean up with `bq rm -r -f -d learning`.

## Practice and self-review
1. Add `--maximum_bytes_billed=1000000` to the first query (without `--dry_run`). What happens, and are you charged?
2. Most dashboards filter by `lesson_id` and the last 30 days. Would you change the clustering order? Why?
3. A colleague says "I added `LIMIT 100`, so it's cheap". When are they right, and when wrong?
4. Write a query on `lesson_events` that counts completions per lesson for yesterday and reads as few bytes as possible.

## References
- [Estimate and control query costs](https://docs.cloud.google.com/bigquery/docs/best-practices-costs)
- [Introduction to partitioned tables](https://docs.cloud.google.com/bigquery/docs/partitioned-tables)
- [Introduction to clustered tables](https://docs.cloud.google.com/bigquery/docs/clustered-tables)
- [BigQuery pricing](https://cloud.google.com/bigquery/pricing)
