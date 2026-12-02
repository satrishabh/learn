**Baseline:** Snowflake as documented in December 2026 (Standard and Enterprise editions; credit figures are for
Gen1 standard warehouses). **Prerequisites:** SQL `SELECT` and `GROUP BY`, and "OLTP vs OLAP vs NoSQL" in the
Databases & SQL topic.

## What you will learn
How Snowflake's three layers (storage, compute and cloud services) fit together, why separating them changes
both performance and cost, and how to watch a query use them. Later lessons in this topic build on these ideas.

## Storage: micro-partitions
Every table is stored in Snowflake-managed cloud storage as **micro-partitions**: compressed, columnar files that
each hold 50 MB to 500 MB of uncompressed data. You never create or size them; Snowflake splits rows as they
are loaded.

For every micro-partition, Snowflake records metadata such as the **range of values** in each column. A query
with `WHERE order_date = '2026-11-03'` skips every micro-partition whose range can't contain that date. This is
**pruning**, and it is the main reason a query on a huge table can be fast. Within the remaining
micro-partitions, Snowflake reads only the columns the query uses.

The trap: pruning works when rows that share a filter value sit close together. Data loaded in date order prunes
well by date. Filter on a column whose values are spread through every micro-partition and Snowflake has to scan
the lot. "Performance tuning and cost management" shows how to check and fix this.

## Compute: virtual warehouses
A **virtual warehouse** is a cluster of compute that runs queries and loads. It holds no data, so you can run many
warehouses on the same tables: one for loading, one for BI, one for data science. They don't slow each other down.

- **Size** sets the power. Each step from X-Small upwards doubles both the compute and the credits per hour (X-Small
  is 1 credit per hour for a Gen1 standard warehouse). A query that parallelises well finishes in about half the
  time on the next size up, for roughly the same total credits.
- **Billing** is per second while the warehouse runs, with a **60-second minimum** each time it starts.
- **Auto-suspend** stops the warehouse after a period of inactivity, and **auto-resume** starts it when a query
  arrives. A suspended warehouse costs nothing.
- **Multi-cluster warehouses** (Enterprise Edition) add clusters of the same size when queries start queuing:
  that is scaling **out** for concurrency, rather than **up** for heavier queries.

A running warehouse also caches table data on local disk. That cache is lost when it suspends, so a very short
auto-suspend can make repeated dashboard queries slower. Most teams start at 60 seconds and adjust.

## Cloud services: the brain
The **cloud services** layer handles sign-in and access control, metadata, query parsing and optimisation, and
transactions. It also keeps the **result cache**: when the same query text runs again on unchanged data, Snowflake
can return the stored result instead of recomputing it. Cloud services usage is billed only when it exceeds 10%
of that day's warehouse usage, so most accounts pay little or nothing for it.

Because the layers are separate, storage is billed on the compressed bytes stored, and compute on the seconds
warehouses run. Scaling one doesn't force you to pay for more of the other.

## Worked example
A walkthrough: it needs a Snowflake account with a role that can create warehouses. `SNOWFLAKE_SAMPLE_DATA` is
the shared sample database; if your account lacks it, an administrator can create it from Snowflake's share.

```sql
CREATE WAREHOUSE IF NOT EXISTS learn_wh
  WAREHOUSE_SIZE = XSMALL
  AUTO_SUSPEND = 60
  AUTO_RESUME = TRUE
  INITIALLY_SUSPENDED = TRUE;
USE WAREHOUSE learn_wh;

-- Turn off the result cache for this session, so every run really executes
ALTER SESSION SET USE_CACHED_RESULT = FALSE;

SELECT o_orderpriority, COUNT(*) AS orders, SUM(o_totalprice) AS revenue
FROM snowflake_sample_data.tpch_sf1.orders
WHERE o_orderdate BETWEEN '1995-01-01' AND '1995-01-31'
GROUP BY o_orderpriority
ORDER BY o_orderpriority;

SELECT query_text, warehouse_size, total_elapsed_time, bytes_scanned
FROM TABLE(information_schema.query_history_by_session(result_limit => 5))
ORDER BY start_time DESC;

ALTER WAREHOUSE learn_wh SUSPEND;
SHOW WAREHOUSES LIKE 'learn_wh';
```

What to look for:
- The first query resumes `learn_wh` automatically. It returns five rows, one per order priority.
- Open the query in **Query History** and view its **Query Profile**. Under the table scan, compare *Partitions
  scanned* with *Partitions total*. That ratio shows how well the date filter pruned. If the rows aren't stored
  roughly in date order, few partitions are skipped: "Performance tuning and cost management" shows how to check.
- The history query shows the warehouse size and the bytes each query scanned. `SHOW WAREHOUSES` reports the state
  `SUSPENDED`, so no more credits are used.

## Practice and self-review
1. Run the orders query twice with `USE_CACHED_RESULT = TRUE`. How does the second run's profile differ?
2. Resize to `SMALL`, rerun, and compare `total_elapsed_time`. Did it halve? Why might it not, on a small query?
3. Explain why two warehouses can query the same table at the same time without competing.
4. A dashboard runs every 2 minutes against a warehouse with a 60-second auto-suspend. What happens to cost and
   to the local cache? What would you change?

## References
- [Snowflake: key concepts and architecture](https://docs.snowflake.com/en/user-guide/intro-key-concepts)
- [Snowflake: overview of warehouses](https://docs.snowflake.com/en/user-guide/warehouses-overview)
- [Snowflake: micro-partitions and data clustering](https://docs.snowflake.com/en/user-guide/tables-clustering-micropartitions)
