**Baseline:** PostgreSQL 19 (the worked example was run on PGlite 0.6.1, which embeds PostgreSQL 19.0).
**Prerequisites:** "Joins, aggregates and window functions" in this topic.

## What you will learn
How a B-tree index replaces a full scan, how to check with `EXPLAIN`, and why column order matters. Then how
transactions make changes succeed or fail together, and which isolation level stops which concurrency bug.

## Indexes: a sorted shortcut with a price
Without an index, PostgreSQL answers `WHERE user_id = 42` with a **sequential scan**: it reads every row. A
**B-tree index** keeps the indexed values sorted, each pointing to its row, so a lookup walks a few pages
instead.

- **Column order matters.** An index on `(user_id, created_at)` is sorted by `user_id` first. It serves
  `user_id = 42`, and `user_id = 42 AND created_at >= ...`. For `created_at` alone, the matching entries are
  spread through the whole index. PostgreSQL 18 added **skip scan**, which can still use such an index when the
  first column has only a few distinct values, but not with thousands of users. Put equality columns first and
  range columns last.
- **The planner decides**, from table statistics. If a condition matches a large share of rows, a sequential
  scan is cheaper and the index is ignored.
- **Wrap the column and you lose the index.** `WHERE lower(email) = ...` needs an index on `(lower(email))`.
- **Every index costs writes.** Each `INSERT` must update every index on the table. Index real, frequent queries.

`EXPLAIN` shows the plan without running the query. `EXPLAIN ANALYZE` runs it and adds real row counts and
timings, so wrap it in `BEGIN` and `ROLLBACK` when the statement changes data. The SQL Interviews track
("Explain query performance with indexes and EXPLAIN") reads plans in more depth.

## Transactions: all or nothing
Outside `BEGIN`, each statement is its own transaction. Inside `BEGIN ... COMMIT`, the statements are one unit.
They are **atomic** (all or nothing), **consistent** (constraints hold at commit), **isolated** (others don't see
uncommitted changes) and **durable** (once `COMMIT` returns, the change is in the write-ahead log on disk).

In PostgreSQL, an error inside a transaction **aborts** it. Every later statement fails until you end the block,
and even `COMMIT` then performs a rollback. Use `SAVEPOINT` and `ROLLBACK TO SAVEPOINT` when you need to
recover from one failed step and carry on.

## Isolation levels and the lost update
| Level | Each statement sees | Main risk left |
|---|---|---|
| Read Committed (default) | data committed before the **statement** started | read-modify-write races |
| Repeatable Read | one snapshot from the transaction's first statement | must retry on a serialization error |
| Serializable | as Repeatable Read, plus checks for unsafe patterns | must retry on a serialization error |

PostgreSQL accepts Read Uncommitted but treats it as Read Committed, so it never shows uncommitted data.

The classic bug is the **lost update**. Two requests both spend credits for learner 1, whose balance is 30:

| Step | Session A | Session B |
|---|---|---|
| 1 | `BEGIN`; reads balance: 30 | |
| 2 | | `BEGIN`; reads balance: 30 |
| 3 | `UPDATE ... SET balance = 20` (30 - 10) | |
| 4 | | `UPDATE ... SET balance = 10` (30 - 20): waits for A's row lock |
| 5 | `COMMIT` | the update goes ahead |
| 6 | | `COMMIT`: balance is 10, though 30 was spent. A's update is lost |

The application computed the new value from a stale read. Fixes, best first:
1. Let the database do the arithmetic: `UPDATE credits SET balance = balance - 20 WHERE user_id = 1`. In Read
   Committed, B's update waits, then re-reads the committed row (20) and writes 0. The `CHECK` rejects overspending.
2. Lock the row when you read it: `SELECT balance FROM credits WHERE user_id = 1 FOR UPDATE`. B waits at step 2.
3. Use Repeatable Read or Serializable. B then fails with `could not serialize access` (SQLSTATE `40001`), and
   your code must retry the whole transaction.

Keep transactions short. Their locks block other writers, and an old open transaction stops `VACUUM` removing
dead rows ("PostgreSQL deep dive" explains why). Never wait for a user or an HTTP call inside one.

## Worked example
A table of progress events with 200,000 rows, then a credit transfer that must not half-happen. Save as
`indexes.sql` and run `psql -q -f indexes.sql`.

```sql
SET TimeZone = 'UTC';
CREATE TABLE progress_events (
  id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id    INT         NOT NULL,
  lesson_id  INT         NOT NULL,
  created_at TIMESTAMPTZ NOT NULL
);
INSERT INTO progress_events (user_id, lesson_id, created_at)
SELECT i % 5000, i % 300, TIMESTAMPTZ '2026-01-01 00:00Z' + i * INTERVAL '1 minute'
FROM generate_series(1, 200000) AS i;
ANALYZE progress_events;

-- 1. No useful index yet
EXPLAIN (COSTS OFF)
SELECT lesson_id, created_at FROM progress_events
WHERE user_id = 42 AND created_at >= TIMESTAMPTZ '2026-04-01 00:00Z';

CREATE INDEX progress_events_user_time ON progress_events (user_id, created_at);
ANALYZE progress_events;

-- 2. Same query: the composite index matches both conditions
EXPLAIN (COSTS OFF)
SELECT lesson_id, created_at FROM progress_events
WHERE user_id = 42 AND created_at >= TIMESTAMPTZ '2026-04-01 00:00Z';

-- 3. Only the second column: the index does not help
EXPLAIN (COSTS OFF)
SELECT count(*) FROM progress_events
WHERE created_at >= TIMESTAMPTZ '2026-04-01 00:00Z';

-- 4. Atomicity: a transfer of course credits
CREATE TABLE credits (
  user_id INT PRIMARY KEY,
  balance INT NOT NULL CHECK (balance >= 0)
);
INSERT INTO credits VALUES (1, 30), (2, 0);

BEGIN;
UPDATE credits SET balance = balance + 50 WHERE user_id = 2;
UPDATE credits SET balance = balance - 50 WHERE user_id = 1;
SELECT * FROM credits;
ROLLBACK;

SELECT * FROM credits ORDER BY user_id;
```

Expected output (psql adds a `psql:indexes.sql:<line>:` prefix to each error line):

```text
                                            QUERY PLAN
---------------------------------------------------------------------------------------------------
 Seq Scan on progress_events
   Filter: ((created_at >= '2026-04-01 00:00:00+00'::timestamp with time zone) AND (user_id = 42))
(2 rows)

                                                 QUERY PLAN
-------------------------------------------------------------------------------------------------------------
 Bitmap Heap Scan on progress_events
   Recheck Cond: ((user_id = 42) AND (created_at >= '2026-04-01 00:00:00+00'::timestamp with time zone))
   ->  Bitmap Index Scan on progress_events_user_time
         Index Cond: ((user_id = 42) AND (created_at >= '2026-04-01 00:00:00+00'::timestamp with time zone))
(4 rows)

                                     QUERY PLAN
------------------------------------------------------------------------------------
 Aggregate
   ->  Seq Scan on progress_events
         Filter: (created_at >= '2026-04-01 00:00:00+00'::timestamp with time zone)
(3 rows)

ERROR:  new row for relation "credits" violates check constraint "credits_balance_check"
DETAIL:  Failing row contains (1, -20).
ERROR:  current transaction is aborted, commands ignored until end of transaction block
 user_id | balance
---------+---------
       1 |      30
       2 |       0
(2 rows)
```

Plan 1 reads the whole table. In plan 2 the bitmap index scan finds the matching rows, then the heap scan reads
only their pages. Plan 3 filters on `created_at` alone, so the index doesn't help. In the transfer, the second
`UPDATE` breaks the `CHECK`, the transaction is aborted, and even the
`SELECT` is refused. After `ROLLBACK`, learner 2's credit has gone too: nothing happened.

## Practice and self-review
1. Create a second index on `(created_at)` and run plan 3 again. What changes? What does the new index cost?
2. Change query 2 to `user_id < 4000`. Why might the planner go back to a sequential scan?
3. Put `SAVEPOINT before_debit;` before the debit and `ROLLBACK TO SAVEPOINT before_debit;` after the error,
   then `COMMIT`. What is the final balance of learner 2? Is that what a transfer should do?
4. Open two `psql` sessions and replay the lost-update timeline. Then replay it with fix 1 and fix 3.

## References
- [PostgreSQL: indexes](https://www.postgresql.org/docs/current/indexes.html)
- [PostgreSQL: using EXPLAIN](https://www.postgresql.org/docs/current/using-explain.html)
- [PostgreSQL: transaction isolation](https://www.postgresql.org/docs/current/transaction-iso.html)
