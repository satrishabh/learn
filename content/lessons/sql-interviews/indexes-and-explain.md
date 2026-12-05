**Baseline:** PostgreSQL 19.0 (run through PGlite 0.6.1). Plans depend on data, statistics and version, so yours
will differ in the details. **Prerequisites:** steps 1 to 7.

"Your query is correct. Now the table has 500 million rows. What do you do?" Senior SQL interviews end here. You
are not expected to predict the exact plan. You are expected to explain how an index works, which queries it can
help, and how you would check with `EXPLAIN`.

## How a B-tree index works

A PostgreSQL table is a **heap**: rows sit in pages in no particular order. An index is a separate structure.
The default type is a **B-tree**:

1. Entries are kept **sorted by the indexed columns**, in pages arranged as a balanced tree: a root, inner pages,
   then leaf pages. Each leaf entry points to a row's location in the heap.
2. A lookup walks from the root to one leaf, so it costs a few page reads even on a huge table.
3. Leaf pages are linked in order, so a range (`>=`, `<`, `BETWEEN`) is one descent and then a sequential walk.
4. Because entries are sorted, the index can also return rows already in `ORDER BY` order, and answer `MIN` and
   `MAX` cheaply.

A B-tree serves `=`, `<`, `<=`, `>`, `>=`, `BETWEEN`, `IN` and `IS NULL`. It serves `LIKE 'abc%'` only in the
`C` locale or with a `text_pattern_ops` index. It never serves `LIKE '%abc'`. In PGlite, whose database uses the `C`
locale, `LIKE 'name123%'` on a plain index became the range `name >= 'name123' AND name < 'name124'`. On a column with an
ICU `en-US` collation, the same query was a `Seq Scan` until a `text_pattern_ops` index was added.

**Indexes are not free.** Every insert and update must maintain every index, and each one takes disk and memory.
Say this before proposing five new indexes.

**Clustered or not?** In PostgreSQL every index is secondary; there is no clustered index.
MySQL's InnoDB stores the table itself in primary-key order, and SQL Server does when the table has a clustered
index (the primary key's, by default). If the interviewer uses another database, say which model you are assuming.

## Composite indexes: column order matters

An index on `(customer_id, ordered_at)` is sorted by `customer_id`, then by `ordered_at` within each customer.

- It serves `WHERE customer_id = 42`, and `WHERE customer_id = 42 AND ordered_at >= ...`, as one tight range.
- It serves `WHERE customer_id = 42 ORDER BY ordered_at DESC LIMIT 10` without a sort.
- **Rule of thumb:** equality columns first, then the range or sort column.
- A condition on `ordered_at` alone can't use the index as one range. Since PostgreSQL 18, a B-tree **skip scan**
  can still use it, by repeating the search for each leading value. That pays off only when the leading column has
  few distinct values. Don't count on it for a column with thousands.

## Covering indexes and index-only scans

If every column a query needs is in the index, PostgreSQL can answer from the index alone: an **Index Only Scan**.
Add non-key columns with `INCLUDE`:

```sql
CREATE INDEX orders_customer_time_amount ON orders (customer_id, ordered_at) INCLUDE (amount);
```

The catch: the index has no visibility information. PostgreSQL checks the table's **visibility map**, and still
visits the heap for pages not marked all-visible. `VACUUM` sets those bits. In `EXPLAIN ANALYZE`, `Heap Fetches`
shows how many rows still needed the table.

## Sargable predicates

A predicate is **sargable** when the database can turn it into an index search. The rule: leave the indexed
column bare on one side of the comparison.

| Not sargable | Sargable rewrite |
|---|---|
| `WHERE date_trunc('month', ordered_at) = '2026-03-01'` | `WHERE ordered_at >= '2026-03-01' AND ordered_at < '2026-04-01'` |
| `WHERE amount + 1 > 400` | `WHERE amount > 399` |
| `WHERE customer_id::text = '42'` | `WHERE customer_id = 42` |
| `WHERE lower(email) = 'a@b.com'` | Keep it, and add an expression index on `lower(email)` |
| `WHERE name LIKE '%son'` | Needs a different tool, such as a trigram index (`pg_trgm`) |

## Reading `EXPLAIN` and `EXPLAIN ANALYZE`

`EXPLAIN` shows the plan and the planner's **estimates**. `EXPLAIN ANALYZE` **runs** the query and adds what
actually happened. For an `UPDATE` or `DELETE`, wrap it in `BEGIN; ... ROLLBACK;`.

1. **It's a tree.** Each `->` is a child node. Children run first and feed their parent.
2. **`cost=4.52..34.31`** is startup cost..total cost, in arbitrary planner units. Use it to compare plans, not
   as milliseconds.
3. **`rows`** is the estimate; **`actual rows`** is the truth. A gap of 10 times or more usually means stale or
   missing statistics (run `ANALYZE`) or a predicate the planner can't estimate.
4. **`loops`**: actual time and rows are averages **per loop**. Multiply by `loops` for the total, for example on
   the inner side of a nested loop.
5. **Scan types:** `Seq Scan` reads the whole table. `Index Scan` walks the index and visits the heap per row.
   `Bitmap Index Scan` plus `Bitmap Heap Scan` collect matching row locations first, then read heap pages in
   physical order. `Index Only Scan` skips the heap when it can.
6. **`Index Searches`** (PostgreSQL 18 and later) counts descents of the index. A skip scan shows more than 1.
7. **`Rows Removed by Filter`** is wasted work. A large number on a big table suggests a missing or unusable index.
8. Since PostgreSQL 18, `EXPLAIN ANALYZE` includes `BUFFERS` by default: pages found in cache (`hit`) and read
   from disk (`read`).

A `Seq Scan` is not automatically bad. On a small table, or when a large share of rows match, reading
everything in order is cheaper than jumping around through an index.

## How to talk about it

Use the same order every time:

1. "First I'd look at the real plan with `EXPLAIN (ANALYZE, BUFFERS)` on production-like data."
2. "I'd find the node where the time or the rows go, and compare estimated with actual rows."
3. "If it's a scan with a big filter, I'd check the predicate is sargable, then propose an index that matches
   it: equality columns first, then the range."
4. "I'd weigh the write cost, and re-check the plan after adding it."

## Worked example

```sql
SET TimeZone = 'UTC';
CREATE TABLE orders (
  order_id    bigint PRIMARY KEY,
  customer_id int NOT NULL,
  ordered_at  timestamptz NOT NULL,
  status      text NOT NULL,
  amount      numeric(10, 2) NOT NULL
);
INSERT INTO orders
SELECT
  g,
  g % 1000 + 1,                                            -- 1,000 customers
  timestamptz '2026-01-01' + (g % 365) * interval '1 day',
  CASE WHEN g % 10 = 0 THEN 'refunded' ELSE 'paid' END,
  (g % 500) + 0.99
FROM generate_series(1, 100000) AS g;
CREATE INDEX orders_customer_time ON orders (customer_id, ordered_at);
ANALYZE orders;
```

One customer's orders in March. `TIMING OFF` and `BUFFERS OFF` hide numbers that change on every run:

```sql
EXPLAIN (ANALYZE, TIMING OFF, SUMMARY OFF, BUFFERS OFF)
SELECT order_id, ordered_at, amount
FROM orders
WHERE customer_id = 42
  AND ordered_at >= '2026-03-01'
  AND ordered_at <  '2026-04-01';
```

Expected result (one real run; costs and estimates vary between runs, because `ANALYZE` samples the table):

```text
Bitmap Heap Scan on orders  (cost=4.52..34.31 rows=8 width=22) (actual rows=8.00 loops=1)
  Recheck Cond: ((customer_id = 42) AND (ordered_at >= '2026-03-01 00:00:00+00'::timestamp with time zone) AND (ordered_at < '2026-04-01 00:00:00+00'::timestamp with time zone))
  Heap Blocks: exact=8
  ->  Bitmap Index Scan on orders_customer_time  (cost=0.00..4.52 rows=8 width=0) (actual rows=8.00 loops=1)
        Index Cond: ((customer_id = 42) AND (ordered_at >= '2026-03-01 00:00:00+00'::timestamp with time zone) AND (ordered_at < '2026-04-01 00:00:00+00'::timestamp with time zone))
        Index Searches: 1
```

- Read it from the inside out. The index scan uses **both** columns in `Index Cond`, so one search returns just
  the 8 matching rows. The heap scan then reads 8 pages.
- The estimate (8 here, 9 on another run) is close to the actual 8 rows, so the statistics are good.
- Rewrite the filter as `date_trunc('month', ordered_at) = '2026-03-01'` and, in this run, the index is used for
  `customer_id` only. The plan reads all 100 of the customer's rows, shows `Rows Removed by Filter: 92`, and
  estimates 1 row instead of about 8, because the planner has no statistics for that expression.

## Interview questions

Each answer quotes a real `EXPLAIN (ANALYZE)` from PostgreSQL 19.0 in PGlite 0.6.1, on the worked example's 100,000
orders. Costs and estimates move a little between runs, because `ANALYZE` samples the table.

**Q: There's an index on `(customer_id, ordered_at)`. Will it help a query that filters only on `ordered_at`?**
Usually not. For one day's orders the plan was a `Seq Scan` with `Rows Removed by Filter: 99726` to find 274 rows.
A skip scan (PostgreSQL 18 and later) would need a separate search for each of the 1,000 customers, so the planner
didn't choose one. With an index on `(status, ordered_at)` instead, where the leading column has only two values,
it did: an `Index Only Scan` with `Index Searches: 5` and a cost of 22 against 2,334. For this query on its own,
the clean answer is an index that leads with `ordered_at`.

**Q: How can an index remove a sort?**
A B-tree returns rows in key order, in either direction. `WHERE customer_id = 42 ORDER BY ordered_at DESC LIMIT 5`
ran as `Index Scan Backward using orders_customer_time` under the `Limit`, with no `Sort` node: it read 5 rows
and stopped. `ORDER BY amount DESC` on the same filter needed a `Sort` (`top-N heapsort`) after reading all 100 of
the customer's rows, because `amount` isn't in the index's order.

**Q: The column is indexed, but `WHERE customer_id::text = '42'` scans the whole table. Why?**
The index stores `customer_id`, not `customer_id::text`, so the cast hides the column: `Seq Scan`, `Rows Removed
by Filter: 99900`. The estimate is off too, 500 rows against 100 actual, because the planner has no statistics for
the expression and falls back to a default guess of 0.5% of the table. Compare like with like (`customer_id =
42`), and fix the type mismatch in the application rather than in the query.

**Q: You add an index on `status`. Why does `WHERE status = 'paid'` still do a sequential scan?**
90% of the rows are `paid`, and reading the table in order is cheaper than jumping through an index to almost every
row. The planner costed the `Seq Scan` at 2,084; with sequential scans disabled, the bitmap plan cost about 2,970. For
`refunded` (10%) it did use the index, but `Heap Blocks: exact=834` means it still read every page of the table,
because refunded orders are spread across all of them. Selectivity matters, and so does how the matching rows are
spread across pages.

**Q: You added `INCLUDE (amount)` to make a covering index. Why is there no `Index Only Scan`?**
The index has no visibility information, so PostgreSQL relies on the visibility map. On the freshly loaded table,
`pg_class.relallvisible` was 0 of 834 pages, and the planner chose a `Bitmap Heap Scan` that read 100 heap pages.
After `VACUUM`, all 834 pages were marked all-visible and the plan became an `Index Only Scan` with `Heap Fetches: 0`,
at a cost of 6.17 against 290.25. On a busy table, autovacuum keeps the map current. If `Heap Fetches` stays high,
check autovacuum on that table.

**Q: Estimated rows say 150, actual rows say 50,100. What happened, and why does it matter?**
Statistics are stale. After 50,000 new orders for customer 7 and no `ANALYZE`, the estimate was 150 against 50,100
actual. After `ANALYZE`, it was 50,795. Here, the plan was the same bitmap scan either way. But every node above
a scan is planned from its row estimate, so a join or sort on top of it would be planned for 150 rows. Autovacuum
analyzes a table once enough rows change; after a bulk load, run `ANALYZE` yourself.

## Practise it

**Practice:** For `SELECT * FROM orders WHERE status = 'paid' AND customer_id = 42 ORDER BY ordered_at DESC
LIMIT 5`, propose one index, explain its column order, and say what you'd look for in `EXPLAIN ANALYZE` to
confirm it works.

## References
- [Using `EXPLAIN`](https://www.postgresql.org/docs/current/using-explain.html)
- [`EXPLAIN` options](https://www.postgresql.org/docs/current/sql-explain.html)
- [Multicolumn indexes and skip scan](https://www.postgresql.org/docs/current/indexes-multicolumn.html)
- [Index-only scans and covering indexes](https://www.postgresql.org/docs/current/indexes-index-only-scans.html)
- [Operator classes (`text_pattern_ops`)](https://www.postgresql.org/docs/current/indexes-opclass.html)
- [Indexes on expressions](https://www.postgresql.org/docs/current/indexes-expressional.html)
