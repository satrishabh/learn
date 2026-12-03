**Baseline:** Databricks with Unity Catalog and Apache Spark 4 (classic or serverless compute), as documented in December 2026. **Prerequisites:** "The lakehouse concept" in this topic, basic Python, and SQL `WHERE` and `GROUP BY`.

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
```python
from pyspark.sql import functions as F

events = spark.read.json("/Volumes/main/raw/events")   # a Unity Catalog volume

completions = (events
    .filter(F.col("event") == "lesson_complete")
    .groupBy("topic")
    .agg(F.count("*").alias("completions"))
    .orderBy(F.desc("completions")))

completions.explain()      # print the plan; nothing has run yet
completions.show(5)        # action: runs the job
completions.write.mode("overwrite").saveAsTable("main.gold.topic_completions")
```

Read the `explain()` output bottom up. You should find the JSON scan with the filter applied early, a partial count per partition, an exchange (the shuffle) by topic, the final count, and another exchange for the sort. On Photon compute the operator names start with `Photon`, but the shape is the same. `show(5)` prints the five busiest topics, and `saveAsTable` writes a Delta table.

## Practice and self-review
1. Count the exchanges in the plan and name the operation behind each.
2. Rewrite the query with `spark.sql` and compare the plans.
3. Explain why defining `completions` returns instantly while `show` takes seconds.

## References
- [Spark SQL, DataFrames and Datasets guide](https://spark.apache.org/docs/latest/sql-programming-guide.html)
- [Databricks documentation](https://docs.databricks.com/)
