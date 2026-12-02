**Baseline:** Databricks with Unity Catalog, as documented in December 2026; Delta Lake as the default table format.
**Prerequisites:** SQL `SELECT`, and "OLTP vs OLAP vs NoSQL" in the Databases & SQL topic.

## What you will learn
Why companies ended up with both a data lake and a data warehouse, and how a **lakehouse** replaces the pair with
one copy of the data. You will see the parts of the Databricks platform, where your data actually lives, and
when a lakehouse is the wrong choice.

## The problem: two systems, two copies
A **data lake** is cheap object storage (Amazon S3, Azure Data Lake Storage, Google Cloud Storage) full of files
such as JSON and Parquet. It holds anything, at any scale, and suits data science. But plain files have no
transactions: a job that fails halfway leaves half-written data, and two writers can corrupt each other.

A **data warehouse** gives reliable tables, SQL and fast BI, but in its own storage. So teams copied data from
the lake into the warehouse. The result was two copies, an ETL job between them that could break, reports that
lagged behind, and two permission systems to keep in step.

## The lakehouse: table features on open files
A lakehouse keeps the data in your object storage, in open formats, and adds warehouse features on top:
- An **open table format** adds a transaction log next to the Parquet files. On Databricks the default is
  **Delta Lake**; Apache Iceberg is also supported. The log gives ACID transactions, schema enforcement and
  time travel ("Delta Lake and the medallion architecture" covers these).
- **One governance layer**, Unity Catalog, controls who can read each table, column and file, for every engine.
- **Many engines on one copy**: SQL for dashboards, Spark for pipelines and Python for ML all read the same tables.

Because the format is open, other tools can read the files too, so the data isn't locked into one engine.

## How Databricks is put together
- The **control plane** runs in Databricks' cloud account: the web UI, job scheduler and Unity Catalog services.
- The **compute plane** processes your data. **Serverless** compute runs in Databricks' account and starts in
  seconds. **Classic** compute (clusters you configure) runs in your own cloud account.
- **Your data** stays in cloud storage that you control. Unity Catalog **managed tables** live in storage
  registered with the catalog; **volumes** hold non-tabular files such as raw JSON.

Compute comes in three shapes: notebooks and interactive clusters for exploration, **jobs** compute for
scheduled pipelines, and **SQL warehouses** for BI tools and SQL users. All three read the same tables.

## When to choose a lakehouse, and when not to
Choose one when data is large or varied (events, logs, files), when BI and ML need the same data, or when you
stream data in continuously. It is not a database for your application: serving single rows to a web request
is OLTP work, so keep that in PostgreSQL. For purely SQL analytics on modest data, a warehouse such as Snowflake
may be simpler to run. The trade-off of open files is that their layout (file sizes, clustering) affects speed,
which "Spark performance and cost tuning" covers.

## Worked example
A first look at the progress service's raw events, from a SQL editor or notebook. This is a walkthrough: it needs
a Databricks workspace where you can create schemas in the `main` catalog.

```sql
CREATE SCHEMA IF NOT EXISTS main.raw;
CREATE SCHEMA IF NOT EXISTS main.bronze;
CREATE VOLUME IF NOT EXISTS main.raw.landing;
-- Upload a few JSON files to /Volumes/main/raw/landing/events/ (Catalog Explorer > the volume > Upload)

-- 1. Query the files where they are: no load step
SELECT *
FROM read_files('/Volumes/main/raw/landing/events/', format => 'json')
LIMIT 5;

-- 2. Turn them into a governed Delta table
CREATE TABLE main.bronze.events_snapshot AS
SELECT *, _metadata.file_path AS source_file
FROM read_files('/Volumes/main/raw/landing/events/', format => 'json');

-- 3. See what a table really is
DESCRIBE DETAIL main.bronze.events_snapshot;
DESCRIBE HISTORY main.bronze.events_snapshot;
```

What to look for:
- Query 1 infers columns from the JSON, so you can explore before deciding on a schema.
- `DESCRIBE DETAIL` shows `format` = `delta`, a `location` in cloud storage, and `numFiles` and `sizeInBytes`:
  the table is Parquet files plus a log, not a box inside a database.
- `DESCRIBE HISTORY` shows one commit, version 0, from the `CREATE TABLE AS SELECT`. Every later write adds a
  version.

## Practice and self-review
1. Query `main.bronze.events_snapshot` from a SQL warehouse and from a notebook with `spark.table(...)`. How
   many copies of the data exist?
2. List three costs of the old "copy from the lake into the warehouse" design.
3. Explain the difference between the control plane and the compute plane, and where classic compute runs.
4. Your team needs to look up one learner's progress in under 10 ms for every page view. Is the lakehouse the
   right store? What would you use?

## References
- [Databricks: what is a data lakehouse?](https://docs.databricks.com/aws/en/lakehouse/)
- [Databricks: high-level architecture](https://docs.databricks.com/aws/en/getting-started/high-level-architecture)
- [Databricks: read_files table-valued function](https://docs.databricks.com/aws/en/sql/language-manual/functions/read_files)
- [Delta Lake documentation](https://docs.delta.io/latest/index.html)
