**Baseline:** PostgreSQL 19 (the worked example was run on PGlite 0.6.1, which embeds PostgreSQL 19.0). The SQL
runs on every supported PostgreSQL version. **Prerequisites:** "Relational modelling" in this topic: tables,
primary keys and foreign keys.

## What you will learn
You will combine tables with joins, summarise them with `GROUP BY`, and add rankings and running counts with
window functions. You will also learn the order in which PostgreSQL evaluates a query, which explains most
"why is my count wrong?" bugs.

## Joins: choose which rows survive
A join pairs rows from two tables using a condition, usually a foreign key.

- `JOIN` (an inner join) keeps only rows that have a match on both sides. A topic with no lessons disappears.
- `LEFT JOIN` keeps every row from the left table. Where there is no match, the right-hand columns are `NULL`.

Two traps catch almost everyone:

1. **A `WHERE` filter on the right-hand table undoes a `LEFT JOIN`.** `WHERE c.completed_on >= ...` is not true
   for the `NULL` rows that the left join added, so they are thrown away. Put the condition in the `ON` clause, or
   in a `FILTER` on the aggregate, as the worked example shows.
2. **Joining two one-to-many tables multiplies rows.** A topic with 3 lessons and 5 completions produces one row
   per completion, not per lesson. `COUNT(l.id)` then counts lessons several times. Count `DISTINCT` keys, or
   aggregate each child table in a subquery before joining. The SQL Interviews track ("Use joins and aggregates
   without changing the grain") practises this.

## Aggregates: many rows become one
`GROUP BY` collapses rows that share a value into one output row, and aggregates summarise each group.

- `COUNT(*)` counts rows. `COUNT(column)` counts non-`NULL` values. After a `LEFT JOIN`, use `COUNT(c.lesson_id)`,
  so that a topic with no match counts 0, not 1.
- `WHERE` filters rows **before** grouping. `HAVING` filters groups **after**, so it can test `COUNT(*) > 2`.
- `COUNT(*) FILTER (WHERE ...)` counts only some rows in each group. It is the clean way to put several
  conditional counts in one query.
- Every selected column must be grouped or aggregated. PostgreSQL relaxes this only when you group by a
  table's primary key, because every other column of that table then has one value per group.

## Window functions: calculate without collapsing
A window function computes a value across related rows but keeps every row. `PARTITION BY` sets which rows are
related, and `ORDER BY` inside `OVER` sets their sequence.

- `RANK()`, `DENSE_RANK()` and `ROW_NUMBER()` number rows. `RANK()` gives ties the same rank and then skips.
- `COUNT(*) OVER (... ORDER BY ...)` is a running count. `LAG(x)` reads the previous row's value.
- A `WINDOW w AS (...)` clause names a window, so several functions can share it.

Window functions are evaluated **after** `GROUP BY` and `HAVING`. So `RANK() OVER (ORDER BY COUNT(*) DESC)`
ranks groups, and you can't use a window function in `WHERE`. Wrap the query in a CTE and filter outside it.

The order of evaluation is: `FROM` and joins, `WHERE`, `GROUP BY`, `HAVING`, window functions, `SELECT`,
`DISTINCT`, `ORDER BY`, `LIMIT`. The SQL Interviews track goes further into ranking ties and window frames.

## Worked example
Learners from the progress service complete lessons. Save as `queries.sql` and run `psql -q -f queries.sql`
against an empty database.

```sql
CREATE TABLE topics (
  id   INT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE
);
CREATE TABLE lessons (
  id       INT PRIMARY KEY,
  topic_id INT NOT NULL REFERENCES topics (id),
  title    TEXT NOT NULL
);
CREATE TABLE completions (
  user_id      INT  NOT NULL,
  lesson_id    INT  NOT NULL REFERENCES lessons (id),
  completed_on DATE NOT NULL,
  PRIMARY KEY (user_id, lesson_id)
);

INSERT INTO topics VALUES (1, 'sql'), (2, 'kafka'), (3, 'snowflake'), (4, 'databricks');
INSERT INTO lessons VALUES
  (10, 1, 'Relational modelling'), (11, 1, 'Joins'), (12, 1, 'Indexes'),
  (20, 2, 'Core concepts'), (21, 2, 'Produce and consume'),
  (30, 3, 'Architecture');
INSERT INTO completions VALUES
  (1, 10, '2026-11-02'), (1, 11, '2026-11-03'), (1, 12, '2026-11-07'),
  (2, 10, '2026-11-03'), (2, 20, '2026-11-04'),
  (3, 10, '2026-11-05'), (3, 20, '2026-11-05'), (3, 21, '2026-11-06');

-- 1. One row per topic, ranked by completions
SELECT t.slug,
       COUNT(DISTINCT l.id)      AS lessons,
       COUNT(c.lesson_id)        AS completions,
       COUNT(DISTINCT c.user_id) AS learners,
       RANK() OVER (ORDER BY COUNT(c.lesson_id) DESC) AS rnk
FROM topics t
LEFT JOIN lessons l     ON l.topic_id = t.id
LEFT JOIN completions c ON c.lesson_id = l.id
GROUP BY t.slug
ORDER BY rnk, t.slug;

-- 2. The trap: a WHERE filter on the right-hand table
SELECT t.slug, COUNT(c.lesson_id) AS recent
FROM topics t
LEFT JOIN lessons l     ON l.topic_id = t.id
LEFT JOIN completions c ON c.lesson_id = l.id
WHERE c.completed_on >= DATE '2026-11-05'
GROUP BY t.slug
ORDER BY t.slug;

-- 3. The fix: filter inside the aggregate, so every topic stays
SELECT t.slug,
       COUNT(c.lesson_id) FILTER (WHERE c.completed_on >= DATE '2026-11-05') AS recent
FROM topics t
LEFT JOIN lessons l     ON l.topic_id = t.id
LEFT JOIN completions c ON c.lesson_id = l.id
GROUP BY t.slug
ORDER BY t.slug;

-- 4. Window functions keep every row
SELECT user_id, completed_on, lesson_id,
       COUNT(*) OVER w                     AS done_so_far,
       completed_on - LAG(completed_on) OVER w AS days_since_last
FROM completions
WINDOW w AS (PARTITION BY user_id ORDER BY completed_on, lesson_id)
ORDER BY user_id, completed_on, lesson_id;
```

Expected output:

```text
    slug    | lessons | completions | learners | rnk
------------+---------+-------------+----------+-----
 sql        |       3 |           5 |        3 |   1
 kafka      |       2 |           3 |        2 |   2
 databricks |       0 |           0 |        0 |   3
 snowflake  |       1 |           0 |        0 |   3
(4 rows)

 slug  | recent
-------+--------
 kafka |      2
 sql   |      2
(2 rows)

    slug    | recent
------------+--------
 databricks |      0
 kafka      |      2
 snowflake  |      0
 sql        |      2
(4 rows)

 user_id | completed_on | lesson_id | done_so_far | days_since_last
---------+--------------+-----------+-------------+-----------------
       1 | 2026-11-02   |        10 |           1 |
       1 | 2026-11-03   |        11 |           2 |               1
       1 | 2026-11-07   |        12 |           3 |               4
       2 | 2026-11-03   |        10 |           1 |
       2 | 2026-11-04   |        20 |           2 |               1
       3 | 2026-11-05   |        10 |           1 |
       3 | 2026-11-05   |        20 |           2 |               0
       3 | 2026-11-06   |        21 |           3 |               1
(8 rows)
```

Query 1 keeps `databricks` (no lessons) and `snowflake` (no completions), and they tie at rank 3. Query 2 loses
both, because their `NULL` dates fail the `WHERE`. Query 3 keeps them with a count of 0. In query 4 the first row
for each learner has no previous row, so `LAG` returns `NULL`, which psql prints as an empty cell.

## Practice and self-review
1. In query 1, replace `COUNT(DISTINCT l.id)` with `COUNT(l.id)`. Why does `sql` now report 5 lessons?
2. Rewrite query 2 with the date condition in the second `ON` clause. Do you get the same result as query 3?
3. Add `HAVING COUNT(c.lesson_id) > 0` to query 1. Which rows go, and why couldn't this be a `WHERE`?
4. Return only each learner's most recent completion, using `ROW_NUMBER()` in a CTE.
5. Change `RANK()` to `DENSE_RANK()`. Which rank changes, if any, and why? Then let all three learners complete
   lesson 30, so `snowflake` ties with `kafka`, and compare the two functions again.

## References
- [PostgreSQL: table expressions and joins](https://www.postgresql.org/docs/current/queries-table-expressions.html)
- [PostgreSQL: aggregate functions](https://www.postgresql.org/docs/current/functions-aggregate.html)
- [PostgreSQL tutorial: window functions](https://www.postgresql.org/docs/current/tutorial-window.html)
