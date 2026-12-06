**Baseline:** Snowflake as documented in December 2026. The Search Optimization Service, the Query Acceleration
Service and multi-cluster warehouses need Enterprise Edition or higher. **Prerequisites:** every earlier lesson in
this topic, especially "Snowflake architecture" (micro-partitions, pruning and warehouses).

## What you will learn
How to diagnose a slow query from its Query Profile, which tuning feature fits which problem, and how to cap,
measure and attribute what Snowflake costs. The habit throughout: find the expensive thing, fix it, measure again.

## Read the Query Profile first
Open the query in Query History and look at its **Query Profile**. The most expensive operator nodes are listed
first. Then check:
| Symptom in the profile | What it means | Usual fix |
|---|---|---|
| *Partitions scanned* close to *Partitions total* | Filters don't prune | Filter on a well-clustered column; consider a clustering key |
| *Bytes spilled to local storage*, or worse, *remote storage* | The warehouse ran out of memory | A larger warehouse, or less data per step (filter or aggregate earlier) |
| A join outputs far more rows than it reads | A many-to-many "exploding" join | Fix the join condition or deduplicate first |
| Long *queued* time in query history | Too many concurrent queries | Multi-cluster warehouse (scale out) |

Scale **up** (a bigger size) for heavy single queries that spill. Scale **out** (more clusters) for many users
at once. A bigger warehouse doesn't help a query that is slow because it scans a badly pruned table.

## Tuning features, and what they cost
- **Clustering keys.** Snowflake orders data by load order, which suits time-based filters on append-only
  tables. For a very large table (multiple terabytes) filtered mainly on another column, define a clustering key.
  **Automatic Clustering** then reorganises micro-partitions in the background, using serverless credits.
  `SYSTEM$CLUSTERING_INFORMATION` reports how well a table is clustered for given columns.
- **Search Optimization Service.** Builds a search access path for selective lookups, such as one `user_id` or
  an exact string, on large tables. It adds storage and serverless maintenance costs.
- **Query Acceleration Service.** Offloads parts of eligible large scans to shared serverless compute, so an
  occasional huge query doesn't force a permanently bigger warehouse.
- **Result cache.** Query results are cached for 24 hours. An identical query reuses the cached result without
  using warehouse credits, as long as the underlying data hasn't changed. The query text must match exactly, and
  functions such as `RANDOM()` or `UUID_STRING()` prevent reuse. Each reuse extends the 24 hours, up to 31 days.

Every serverless feature bills in the background. Check its cost in `ACCOUNT_USAGE` before and after enabling it.

## Cost controls
- **Auto-suspend and auto-resume** on every warehouse. Idle time is billed, and so is the 60-second minimum at
  each resume.
- **Separate warehouses per workload** (loading, BI, data science), each sized for its job. Costs then show up
  per team, and one team's heavy job doesn't slow another's dashboards.
- **Resource monitors** set a credit quota on warehouses, with actions to notify or suspend. Only `ACCOUNTADMIN`
  can create them, and a monitor does nothing until it is assigned to warehouses or the account. They track
  warehouses only: use **budgets** for serverless features and AI services.
- **Attribution.** `WAREHOUSE_METERING_HISTORY` shows credits per warehouse per hour, and
  `QUERY_ATTRIBUTION_HISTORY` shows compute credits per query (excluding idle time; latency up to eight hours).
  Use `QUERY_TAG` to label queries by team or pipeline.

## Worked example
A walkthrough: it needs `ACCOUNTADMIN` (or a role granted access to the `SNOWFLAKE` database) and the
`learn_wh` warehouse and `events_raw` table from earlier lessons. `ACCOUNT_USAGE` views lag behind by minutes to
hours, so a fresh account shows little.

```sql
USE ROLE ACCOUNTADMIN;

-- 1. Guardrails
ALTER WAREHOUSE learn_wh SET AUTO_SUSPEND = 60 AUTO_RESUME = TRUE;

CREATE RESOURCE MONITOR monthly_cap WITH CREDIT_QUOTA = 100
  TRIGGERS ON 80 PERCENT DO NOTIFY ON 100 PERCENT DO SUSPEND;
ALTER WAREHOUSE learn_wh SET RESOURCE_MONITOR = monthly_cap;   -- a monitor does nothing until assigned

-- 2. Which warehouses used the credits?
SELECT warehouse_name, SUM(credits_used) AS credits
FROM snowflake.account_usage.warehouse_metering_history
WHERE start_time > DATEADD(day, -30, CURRENT_TIMESTAMP())
GROUP BY 1 ORDER BY 2 DESC;

-- 3. Which kinds of query cost most? (similar queries share a parameterised hash)
SELECT query_parameterized_hash,
       ANY_VALUE(query_id) AS example_query_id,
       COUNT(*) AS runs,
       SUM(credits_attributed_compute) AS credits
FROM snowflake.account_usage.query_attribution_history
WHERE start_time > DATEADD(day, -7, CURRENT_TIMESTAMP())
GROUP BY 1 ORDER BY credits DESC
LIMIT 10;

-- 4. Which queries spilled or pruned badly?
SELECT query_id, warehouse_size, partitions_scanned, partitions_total,
       bytes_spilled_to_local_storage, bytes_spilled_to_remote_storage
FROM snowflake.account_usage.query_history
WHERE start_time > DATEADD(day, -7, CURRENT_TIMESTAMP())
  AND (bytes_spilled_to_remote_storage > 0 OR partitions_scanned > 0.8 * partitions_total)
ORDER BY total_elapsed_time DESC
LIMIT 10;

-- 5. How well is events_raw clustered for time filters?
SELECT SYSTEM$CLUSTERING_INFORMATION('learn.public.events_raw', '(loaded_at)');
```

What to look for: query 2 tells you which workload to examine first, and query 3 which repeated query inside
it. Open an `example_query_id` in Query History and read its profile. Query 4 lists candidates for a bigger
warehouse (remote spill) or better pruning. Query 5 returns JSON. A low `average_depth` relative to
`total_partition_count` means filters on `loaded_at` prune well.

## Practice and self-review
1. A query spills 40 GB to remote storage on a `MEDIUM` warehouse. What do you try first, and how do you check
   it worked?
2. Thirty analysts complain that dashboards queue every Monday at 09:00. Scale up or out? Why?
3. Why can't a resource monitor stop a runaway Automatic Clustering bill? What would you use?
4. Run the same `SELECT` twice, then once with its keywords in lower case. Which runs reuse the result cache?
5. Add `ALTER SESSION SET QUERY_TAG = 'stats-service';` to a job and group query 3 by tag instead.

## References
- [Snowflake: analyse queries using Query Profile](https://docs.snowflake.com/en/user-guide/ui-query-profile)
- [Snowflake: working with resource monitors](https://docs.snowflake.com/en/user-guide/resource-monitors)
- [Snowflake: QUERY_ATTRIBUTION_HISTORY view](https://docs.snowflake.com/en/sql-reference/account-usage/query_attribution_history)
- [Snowflake: clustering keys and clustered tables](https://docs.snowflake.com/en/user-guide/tables-clustering-keys)
