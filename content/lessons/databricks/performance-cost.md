**Baseline:** Databricks with Unity Catalog and Apache Spark 4 (classic or serverless compute), as documented in
December 2026; the local example uses PySpark 4.3.0. Defaults quoted are Apache Spark's unless marked otherwise. **Prerequisites:** every earlier lesson
in this topic, especially "Apache Spark DataFrames" (shuffles and plans).

## What you will learn
How to find where a slow Spark job spends its time, which fixes match which symptom, and how to see and control
what your Databricks compute costs. The rule throughout: measure first, change one thing, measure again.

## Read the Spark UI before touching settings
Open the job's Spark UI (or the query profile for SQL warehouses and serverless) and find the **stage** that
takes longest. Then compare its tasks:
| Symptom | What you see | Usual fix |
|---|---|---|
| **Skew** | Max task time far above the median; one task reads much more shuffle data | Let AQE split skewed partitions; filter out or treat hot keys separately |
| **Spill** | "Spill (memory)" and "Spill (disk)" on tasks | More memory per task, fewer columns before the shuffle, or more partitions |
| **Huge shuffle** | Large shuffle read and write | Filter and select earlier; broadcast the small side of a join |
| **Too many small files** | Many tasks that each read a few KB | Compact the table (`OPTIMIZE`) |
| **Slow Python** | `BatchEvalPython` or `ArrowEvalPython` in the plan | Use built-in functions, or a vectorised pandas UDF |

## Joins, shuffles and Adaptive Query Execution
A join of two large tables is a **sort-merge join**: both sides are shuffled by the key. If one side is small,
Spark can **broadcast** it, sending a full copy to every executor so the big side is never shuffled. Spark does
this automatically below `spark.sql.autoBroadcastJoinThreshold` (10 MB by default). `F.broadcast(df)` forces it.
Broadcasting a table that is not small can run executors, or the driver, out of memory.

**Adaptive Query Execution** (AQE, on by default) re-plans at run time, once real shuffle sizes are known:
- it **coalesces** small shuffle partitions, so the default of 200 `spark.sql.shuffle.partitions` matters less;
- it **switches** a sort-merge join to a broadcast join when one side turns out to be small;
- it **splits skewed partitions** in sort-merge joins, so one hot key doesn't make one task run for an hour.

AQE can't fix a skewed `groupBy` on one dominant key, or data read that you never needed. Filter early, select
only the columns you use, and check that file pruning happens: Delta keeps min and max statistics per file, so
filters on clustered columns skip whole files.

## Data layout and the engine
- **Liquid clustering** (`CLUSTER BY`) groups rows by the columns you filter on. `OPTIMIZE` applies it and compacts
  small files. Pick one or two columns that appear in most filters.
- **Predictive optimization** runs `OPTIMIZE`, `VACUUM` and statistics collection on Unity Catalog managed tables
  for you. Check whether it is enabled for your catalog before scheduling these by hand.
- **Photon**, Databricks' vectorised engine, speeds up SQL and DataFrame operations. It is always on for SQL
  warehouses and serverless compute, and on by default for classic compute. UDFs don't run in Photon, so that
  part of the query falls back to Spark: another reason to prefer built-in functions.

## Cost: pay for compute only while it works
Most Databricks cost is compute, billed in DBUs (Databricks Units) per hour, plus your cloud provider's charge for
classic VMs.
- Run scheduled work on **jobs compute** or **serverless jobs**, not an all-purpose cluster: all-purpose compute
  has a higher DBU rate and tends to be left running.
- Set **auto-termination** on interactive clusters, and use **cluster policies** to cap size and require tags.
- On classic compute, run workers on **spot instances** for fault-tolerant batch work; keep the driver on-demand.
- Measure: the `system.billing.usage` table records every DBU, with the job ID and your custom tags.

## On Databricks
Check a join's plan, then find the most expensive jobs of the last 30 days. This needs a Databricks workspace,
and the billing query needs access to system tables; the worked example below runs the join part locally.

```python
from pyspark.sql import functions as F

events = spark.table("main.silver.events")      # large: one row per event
topics = spark.table("main.ref.topics")         # small: one row per topic

per_category = (events
    .filter(F.col("event_ts") >= "2026-11-01")
    .select("topic", "user_id")
    .join(F.broadcast(topics.select("topic", "category")), "topic")
    .groupBy("category")
    .agg(F.countDistinct("user_id").alias("learners")))

per_category.explain(mode="formatted")

spark.sql("""
    SELECT u.usage_metadata.job_id AS job_id,
           ROUND(SUM(u.usage_quantity * p.pricing.effective_list.default), 2) AS list_cost
    FROM system.billing.usage AS u
    JOIN system.billing.list_prices AS p
      ON u.sku_name = p.sku_name
     AND u.usage_end_time >= p.price_start_time
     AND (p.price_end_time IS NULL OR u.usage_end_time < p.price_end_time)
    WHERE u.usage_date >= current_date() - INTERVAL 30 DAYS
      AND u.usage_metadata.job_id IS NOT NULL
    GROUP BY ALL
    ORDER BY list_cost DESC
    LIMIT 10
""").show(truncate=False)
```

What to look for:
- The plan starts with `AdaptiveSparkPlan`, and shows a `BroadcastHashJoin` fed by a `BroadcastExchange` of the
  small table (operator names start with `Photon` on Photon compute). Only the aggregation causes shuffle
  `Exchange`s: two, because `countDistinct` aggregates in two steps. Remove `F.broadcast` and compare.
- The scan of `events` carries the date filter, so files whose statistics rule out November can be skipped.
- The billing query ranks jobs by estimated list-price cost. Your invoice may differ if you have negotiated rates.

## Worked example
The join part in Spark local mode, run with and without the broadcast hint. Automatic broadcasting is turned off
so that only the hint decides. Install `pip install pyspark==4.3.0` (Java 17, 21 or 25 must be installed), then save
as `join_plans.py`:

```python
import contextlib
import io
import re

from pyspark.sql import SparkSession, functions as F

spark = (SparkSession.builder
         .master("local[2]")
         .config("spark.sql.shuffle.partitions", "4")
         .config("spark.sql.autoBroadcastJoinThreshold", "-1")   # no automatic broadcast: hints decide
         .config("spark.ui.enabled", "false")
         .getOrCreate())
spark.sparkContext.setLogLevel("ERROR")

events = spark.sql("""SELECT * FROM VALUES
    ('kafka', 'asha', DATE'2026-11-02'), ('kafka', 'ravi', DATE'2026-11-03'),
    ('spark', 'asha', DATE'2026-11-04'), ('terraform', 'meera', DATE'2026-11-05'),
    ('kafka', 'asha', DATE'2026-11-06'), ('spark', 'ravi', DATE'2026-10-30')
    AS events(topic, user_id, event_date)""")
topics = spark.sql("""SELECT * FROM VALUES
    ('kafka', 'streaming'), ('spark', 'data'), ('terraform', 'infrastructure')
    AS topics(topic, category)""")

def per_category(small):
    return (events
        .filter(F.col("event_date") >= "2026-11-01")
        .select("topic", "user_id")
        .join(small.select("topic", "category"), "topic")
        .groupBy("category")
        .agg(F.countDistinct("user_id").alias("learners"))
        .orderBy("category"))

def operators(df):
    """The physical operators that move or join data, in the order explain() prints them (top down)."""
    out = io.StringIO()
    with contextlib.redirect_stdout(out):
        df.explain()
    names = [re.match(r"[\s:+*-]*(\w+)", line).group(1) for line in out.getvalue().splitlines()[1:] if line.strip()]
    return [n for n in names if "Join" in n or "Exchange" in n]

print("no hint:  ", ", ".join(operators(per_category(topics))))
hinted = per_category(F.broadcast(topics))
print("broadcast:", ", ".join(operators(hinted)))
for row in hinted.collect():
    print(f"{row.category}: {row.learners}")
spark.stop()
```

Expected output:

```text
no hint:   Exchange, Exchange, Exchange, SortMergeJoin, Exchange, Exchange
broadcast: Exchange, Exchange, Exchange, BroadcastHashJoin, BroadcastExchange
data: 1
infrastructure: 1
streaming: 2
```

The operators are listed top down, as `explain()` prints them. Without the hint, both sides of the join are
shuffled by `topic` (the last two `Exchange`s) so that `SortMergeJoin` can merge them. With it, the small table
is copied to every executor once (`BroadcastExchange`) and the large side is not shuffled for the join at all.
The three `Exchange`s in both plans come from the aggregation (two, for `countDistinct`) and the `orderBy`.
The answer is the same either way: only the cost changes. The October event is filtered out before the join.

## Practice and self-review
1. Run the job, open the Spark UI, and record the longest stage's median and maximum task time.
2. In one sentence each, explain why spill, skew and small files slow a job, and give one fix for each.
3. Why can broadcasting a 5 GB table fail even though it avoids a shuffle?
4. Change the billing query to group by `sku_name`. Which kind of compute costs you most?
5. An all-purpose cluster runs a nightly job and sits idle all day. List two changes and how you would prove they
   saved money.

## References
- [Apache Spark: performance tuning and AQE](https://spark.apache.org/docs/latest/sql-performance-tuning.html)
- [Databricks: liquid clustering](https://docs.databricks.com/aws/en/delta/clustering)
- [Databricks: billable usage system table](https://docs.databricks.com/aws/en/admin/system-tables/billing)
- [Databricks: compute configuration recommendations](https://docs.databricks.com/aws/en/compute/cluster-config-best-practices)
