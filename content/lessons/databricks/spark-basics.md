**Baseline:** Databricks with Unity Catalog and Apache Spark 4 (classic or serverless compute), as documented in December 2026; the local example uses PySpark 4.3.0. **Prerequisites:** "The lakehouse concept" in this topic, basic Python, and SQL `WHERE` and `GROUP BY`.

## What you will learn
How a Spark DataFrame is spread across a cluster, why Spark waits for an action before running anything, and how to read the plan it builds.

## DataFrames spread across a cluster
A Spark DataFrame looks like a table with named, typed columns, but its rows are split into **partitions** across machines. A **driver** plans the work, and **executors** process partitions in parallel. In a Databricks notebook, a ready-made `SparkSession` is available as `spark`.

The DataFrame API and Spark SQL compile to the same engine, so `df.filter(...)` and `spark.sql("SELECT ... WHERE ...")` give the same plan. Use whichever reads better.

## Lazy evaluation: transformations and actions
- **Transformations** such as `select`, `filter`, `withColumn`, `join` and `groupBy` return a new DataFrame. Nothing runs yet; Spark records the step.
- **Actions** such as `show`, `count`, `collect` and `write` need a result, so Spark optimizes the whole plan and executes it across the cluster.

Laziness lets the optimizer see the full job first. It can push a filter into the file scan so less data is read, skip unused columns, and reorder joins. It also means a mistake in a transformation may only surface when an action runs.

## Narrow and wide transformations
`filter` and `select` are **narrow**: each partition is processed on its own. `groupBy`, `join` and `orderBy` are **wide**: rows with the same key must meet, so Spark **shuffles** data across the network. Shuffles are usually the most expensive part of a job, so filter early.

Avoid `collect()` on large data. It pulls every row to the driver, which can run out of memory. Use `show`, `limit`, or write to a table.

## Worked example
The same job runs on your machine in local mode: Spark starts inside one JVM and uses threads as executors. Install
it with `pip install pyspark==4.3.0` (Java 17, 21 or 25 must be installed), then save as `completions.py`:

```python
import contextlib
import io
import json
import re

from pyspark.sql import SparkSession, functions as F

spark = (SparkSession.builder
         .master("local[2]")                              # two worker threads on this machine
         .config("spark.sql.shuffle.partitions", "4")     # default 200 is for clusters
         .config("spark.ui.enabled", "false")
         .getOrCreate())
spark.sparkContext.setLogLevel("ERROR")

# A few completion events as JSON Lines, the format the lesson reads from a volume on Databricks.
rows = [("asha", "kafka", "lesson_complete"), ("ravi", "kafka", "lesson_complete"),
        ("asha", "spark", "lesson_complete"), ("meera", "kafka", "lesson_start"),
        ("meera", "spark", "lesson_complete"), ("ravi", "terraform", "lesson_complete"),
        ("asha", "kafka", "lesson_complete")]
with open("events.json", "w") as f:
    for user, topic, event in rows:
        f.write(json.dumps({"user": user, "topic": topic, "event": event}) + "\n")

events = spark.read.schema("user STRING, topic STRING, event STRING").json("events.json")

completions = (events
    .filter(F.col("event") == "lesson_complete")
    .groupBy("topic")
    .agg(F.count("*").alias("completions"))
    .orderBy(F.desc("completions"), "topic"))

# explain() only plans: nothing has run yet. Print each operator name, bottom up (the order it runs in).
plan = io.StringIO()
with contextlib.redirect_stdout(plan):
    completions.explain()
operators = [re.match(r"[\s:+*-]*(\w+)", line).group(1)
             for line in plan.getvalue().splitlines()[1:] if line.strip()]
print("plan:", " -> ".join(reversed(operators)))

completions.show()           # an action: runs the job
spark.stop()
```

Expected output:

```text
plan: FileScan -> Filter -> Project -> HashAggregate -> Exchange -> HashAggregate -> Exchange -> Sort -> AdaptiveSparkPlan
+---------+-----------+
|    topic|completions|
+---------+-----------+
|    kafka|          3|
|    spark|          2|
|terraform|          1|
+---------+-----------+
```

The plan reads bottom up, in the order Spark runs it. `FileScan` reads the JSON and is handed the filter
(`PushedFilters` in the full `explain()` output); `Project` keeps only the column the rest needs. The first
`HashAggregate` is a partial count in each partition, the first `Exchange` is the shuffle that brings each topic
to one partition, and the second `HashAggregate` adds the partial counts up. The second `Exchange` range-partitions
the rows for `Sort`. `AdaptiveSparkPlan` on top means adaptive query execution can still change the plan once the
shuffle sizes are known. Nothing ran until `show()`, the action.

## The same job on Databricks
On Databricks the `spark` session already exists, and the data comes from a Unity Catalog volume:

```python
from pyspark.sql import functions as F

events = spark.read.json("/Volumes/main/raw/landing/events/")   # the volume from "The lakehouse concept"

completions = (events
    .filter(F.col("event") == "lesson_complete")
    .groupBy("topic")
    .agg(F.count("*").alias("completions"))
    .orderBy(F.desc("completions")))

completions.explain()      # print the plan; nothing has run yet
completions.show(5)        # action: runs the job
spark.sql("CREATE SCHEMA IF NOT EXISTS main.gold")
completions.write.mode("overwrite").saveAsTable("main.gold.topic_completions")
```

The plan has the same shape. On Photon compute the operator names start with `Photon`. `show(5)` prints the five
busiest topics, and `saveAsTable` writes the result as a Delta table, which needs a catalog: local mode has none,
so the local example stops at `show()`.

## Practice and self-review
1. Count the exchanges in the plan and name the operation behind each.
2. Rewrite the query with `spark.sql` and compare the plans.
3. Explain why defining `completions` returns instantly while `show` takes seconds.

## References
- [Spark SQL, DataFrames and Datasets guide](https://spark.apache.org/docs/latest/sql-programming-guide.html)
- [Databricks documentation](https://docs.databricks.com/)
