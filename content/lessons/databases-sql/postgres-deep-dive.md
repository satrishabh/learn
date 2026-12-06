**Baseline:** PostgreSQL 19 (the worked example was run on PGlite 0.6.1, which embeds PostgreSQL 19.0).
**Prerequisites:** "Indexes and transactions" and "OLTP vs OLAP vs NoSQL" in this topic.

## What you will learn
What happens inside PostgreSQL when you update a row, and why that makes `VACUUM` essential. Then three features
that keep PostgreSQL the default choice for growing products: `JSONB` with GIN indexes, declarative
partitioning, and the basics of running it in production.

## MVCC: every update writes a new row version
PostgreSQL uses **multi-version concurrency control** (MVCC). An `UPDATE` never changes a row in place. It marks
the old version as deleted by its transaction (the hidden `xmax` column) and writes a new version (with its
creator in `xmin`). Each transaction reads with a **snapshot**, so it sees the versions that were committed when
the snapshot was taken. Readers never block writers, and writers never block readers.

The cost is **dead row versions**. Once no snapshot can see an old version, `VACUUM` marks its space reusable.
**Autovacuum** does this in the background, and also refreshes planner statistics and **freezes** old rows so
32-bit transaction IDs can wrap around safely.

Traps to watch for:
- **Long transactions.** A session left `idle in transaction` for hours, after it has written a row or while it
  holds a Repeatable Read snapshot, holds back the cleanup horizon: vacuum can't remove row versions that died
  after it began. It also keeps every lock it took. Tables and indexes bloat. Set
  `idle_in_transaction_session_timeout`.
- **Hot, frequently updated rows** (counters, queues). If no indexed column changes and the page has room, PostgreSQL
  makes a **HOT** (heap-only tuple) update, which skips index maintenance. Indexing a column you update often
  prevents this.
- **Big batch deletes** leave as much dead space as they remove. Dropping a partition (below) avoids it.

## JSONB and GIN indexes
`JSONB` stores parsed, binary JSON. Use it for attributes that vary per row, such as event payloads. A **GIN**
index indexes the keys and values inside each document. The `jsonb_path_ops` operator class is smaller and
faster for containment (`@>`) and JSON path queries, but it can't answer key-exists operators such as `?`.

The trap: a GIN index serves operators, not every expression. `payload @> '{"client": {"app": "ios"}}'` uses it.
`payload -> 'client' ->> 'app' = 'ios'` means the same thing but can't use it. That needs a B-tree expression
index on `((payload -> 'client' ->> 'app'))`. If you filter, join or sort on a field all the time, promote it to a
real column.

## Partitioning large tables
Declarative partitioning splits one logical table into child tables by `RANGE`, `LIST` or `HASH` of a key. Time
ranges are the usual choice for event data:
- **Partition pruning**: when the `WHERE` clause constrains the key, the planner skips partitions that can't match.
- **Cheap retention**: `DROP TABLE page_views_2025_01` (or `DETACH PARTITION`) removes a month at once, with no
  dead rows and no long `DELETE`.

Partitioning isn't a free speed-up. A primary key or unique constraint must include the partition key. Queries
that don't filter on the key scan every partition, and thousands of partitions slow planning. Consider it once a
table reaches tens of millions of rows or needs time-based retention.

## Running PostgreSQL in production
- **Connections**: each connection is a server process with its own memory. Put a pooler such as PgBouncer in
  front of many app instances. In transaction pooling mode, session state such as `SET` does not carry from one
  transaction to the next.
- **Backups**: `pg_dump` makes logical copies, good for small databases and migrations. For point-in-time
  recovery (PITR), take base backups and archive the WAL continuously, then replay to just before the mistake.
- **Replicas**: streaming replication feeds read replicas. They are usually asynchronous, so a read just after a
  write may not see it yet.
- **Query statistics**: add `pg_stat_statements` to `shared_preload_libraries`, restart, then
  `CREATE EXTENSION pg_stat_statements`. Rank queries by `total_exec_time` to find what costs the most overall.

## Worked example
Save as `deep.sql` and run `psql -q -f deep.sql` against an empty database.

```sql
SET TimeZone = 'UTC';
-- 1. MVCC: an UPDATE writes a new row version
CREATE TABLE lesson_stats (lesson_id INT PRIMARY KEY, views INT NOT NULL);
INSERT INTO lesson_stats VALUES (1, 0);
SELECT ctid, views FROM lesson_stats;
UPDATE lesson_stats SET views = views + 1 WHERE lesson_id = 1;
SELECT ctid, views FROM lesson_stats;

-- 2. JSONB with a GIN index
CREATE TABLE lesson_events (id BIGINT PRIMARY KEY, payload JSONB NOT NULL);
INSERT INTO lesson_events
SELECT i, jsonb_build_object(
  'type',   (ARRAY['view', 'complete', 'quiz_failed'])[1 + i % 3],
  'lesson', i % 400,
  'client', jsonb_build_object('app', CASE WHEN i % 50 = 0 THEN 'ios' ELSE 'web' END))
FROM generate_series(1, 60000) AS i;
CREATE INDEX lesson_events_payload ON lesson_events USING GIN (payload jsonb_path_ops);
ANALYZE lesson_events;

EXPLAIN (COSTS OFF)
SELECT count(*) FROM lesson_events WHERE payload @> '{"client": {"app": "ios"}}';

EXPLAIN (COSTS OFF)
SELECT count(*) FROM lesson_events WHERE payload -> 'client' ->> 'app' = 'ios';

SELECT payload ->> 'type' AS type, count(*)
FROM lesson_events WHERE payload @> '{"client": {"app": "ios"}}'
GROUP BY 1 ORDER BY 1;

-- 3. Range partitioning and partition pruning
CREATE TABLE page_views (
  viewed_at TIMESTAMPTZ NOT NULL,
  lesson_id INT NOT NULL
) PARTITION BY RANGE (viewed_at);
CREATE TABLE page_views_2026_11 PARTITION OF page_views
  FOR VALUES FROM ('2026-11-01 00:00Z') TO ('2026-12-01 00:00Z');
CREATE TABLE page_views_2026_12 PARTITION OF page_views
  FOR VALUES FROM ('2026-12-01 00:00Z') TO ('2027-01-01 00:00Z');

EXPLAIN (COSTS OFF)
SELECT count(*) FROM page_views WHERE viewed_at >= '2026-12-01 00:00Z';
```

Expected output:

```text
 ctid  | views
-------+-------
 (0,1) |     0
(1 row)

 ctid  | views
-------+-------
 (0,2) |     1
(1 row)

                                 QUERY PLAN
----------------------------------------------------------------------------
 Aggregate
   ->  Bitmap Heap Scan on lesson_events
         Recheck Cond: (payload @> '{"client": {"app": "ios"}}'::jsonb)
         ->  Bitmap Index Scan on lesson_events_payload
               Index Cond: (payload @> '{"client": {"app": "ios"}}'::jsonb)
(5 rows)

                                  QUERY PLAN
-------------------------------------------------------------------------------
 Aggregate
   ->  Seq Scan on lesson_events
         Filter: (((payload -> 'client'::text) ->> 'app'::text) = 'ios'::text)
(3 rows)

    type     | count
-------------+-------
 complete    |   400
 quiz_failed |   400
 view        |   400
(3 rows)

                                    QUERY PLAN
-----------------------------------------------------------------------------------
 Aggregate
   ->  Seq Scan on page_views_2026_12 page_views
         Filter: (viewed_at >= '2026-12-01 00:00:00+00'::timestamp with time zone)
(3 rows)
```

The `ctid` is a row version's physical location (page, item). After the update the row lives at `(0,2)`; the
version at `(0,1)` is dead until vacuum clears it. The containment query uses the GIN index, while the
equivalent `->>` query falls back to a sequential scan. The partitioned query reads only the December partition.

## Practice and self-review
1. Run `UPDATE lesson_stats SET views = views + 1` twice more, then `VACUUM lesson_stats`, and check `ctid`
   again. Explain what you see.
2. Add `CREATE INDEX ON lesson_events ((payload -> 'client' ->> 'app'))`, run `ANALYZE`, and check the second plan.
3. Run `SELECT count(*) FROM page_views WHERE lesson_id = 7` with `EXPLAIN`. How many partitions does it scan?
4. In one `psql` session run `BEGIN; UPDATE lesson_stats SET views = views + 1;` and leave it open. Why does this
   worry an on-call engineer? Would `BEGIN; SELECT 1;` under Read Committed worry them as much?
5. Explain why PITR needs both a base backup and continuous WAL archiving.

## References
- [PostgreSQL: MVCC introduction](https://www.postgresql.org/docs/current/mvcc-intro.html)
- [PostgreSQL: routine vacuuming](https://www.postgresql.org/docs/current/routine-vacuuming.html)
- [PostgreSQL: JSONB indexing](https://www.postgresql.org/docs/current/datatype-json.html#JSON-INDEXING)
- [PostgreSQL: table partitioning](https://www.postgresql.org/docs/current/ddl-partitioning.html)
