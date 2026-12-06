**Baseline:** PostgreSQL 19 with `psql` for the worked example; the other stores are compared by concept, not by version. **Prerequisites:** *Relational modelling* and *Indexes and transactions*.

## What you will learn
How to describe a workload by its access pattern, and how that pattern points to a transactional database, a warehouse or a NoSQL store.

## Two shapes of work
**OLTP** serves your application: many small reads and writes by key in short transactions, where latency and correctness matter. PostgreSQL and MySQL store rows together and find them through B-tree indexes.

**OLAP** answers questions across history, such as revenue per month. Each query scans millions of rows but few columns. Warehouses such as Snowflake, BigQuery and Databricks SQL store data by column, compressed, and spread scans across machines. Heavy reports on your OLTP primary slow user traffic, so copy changes to a warehouse with a pipeline or change data capture.

## NoSQL families
- **Key-value** (Redis, DynamoDB): get and set by key, very fast; often a cache.
- **Document** (MongoDB): whole JSON documents by id, flexible shape.
- **Wide-column** (Cassandra): huge write volume, partitioned by a key chosen up front.
- **Vector** (pgvector or a dedicated store): similarity search; see *Vector Databases & Semantic Search*.

Most give up joins for speed on queries you plan in advance, and an unplanned query can be slow or impossible. Transactions across records are limited or missing: MongoDB and DynamoDB offer them, but both document a higher cost than single-record writes (DynamoDB does two writes per item and allows up to 100 actions).

## A practical default
Start with PostgreSQL. It covers transactions, `JSONB` documents, full-text search and vectors well enough for most products. Add another system only when you can name the access pattern it serves better and have measured the problem, because each one adds backups, monitoring and data to keep in sync.

## Worked example
Both shapes on one PostgreSQL table. Run `psql -f workloads.sql`.

```sql
CREATE TABLE orders (
  id          BIGINT PRIMARY KEY,
  customer_id INT NOT NULL,
  amount      NUMERIC(10, 2) NOT NULL,
  ordered_on  DATE NOT NULL
);

INSERT INTO orders (id, customer_id, amount, ordered_on)
SELECT i, i % 1000, 10 + (i % 5) * 5, DATE '2026-01-01' + (i % 90)
FROM generate_series(1, 90000) AS i;

-- OLTP: one short transaction that touches a single row by key
BEGIN;
UPDATE orders SET amount = amount + 5 WHERE id = 42;
SELECT id, customer_id, amount FROM orders WHERE id = 42;
COMMIT;

-- OLAP: read every row, use two columns, aggregate
SELECT date_trunc('month', ordered_on)::date AS month,
       COUNT(*) AS orders,
       SUM(amount) AS revenue
FROM orders
GROUP BY 1
ORDER BY 1;
```

Expected results:

```text
 id | customer_id | amount
----+-------------+--------
 42 |          42 |  25.00
(1 row)

   month    | orders |  revenue
------------+--------+-----------
 2026-01-01 |  31000 | 610000.00
 2026-02-01 |  28000 | 560005.00
 2026-03-01 |  31000 | 630000.00
(3 rows)
```

The transaction touches one row through the primary key; the report reads all 90,000.

## Practice and self-review
1. Prefix the two `SELECT` queries with `EXPLAIN ANALYZE` and compare scan types. (On the `UPDATE` it would run the change too.)
2. Choose a store for a shopping cart, a finance dashboard and a session store, naming the deciding access pattern.

## References
- [PostgreSQL: using EXPLAIN](https://www.postgresql.org/docs/current/using-explain.html)
