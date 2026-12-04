**Baseline:** PostgreSQL 19.0 (run through PGlite 0.6.1). **Prerequisites:** joins, `GROUP BY` and nulls (steps 2 and 4).

"Find customers who never ordered" is a classic interview prompt. There are four ways to write it, and one of them
silently returns nothing. This lesson covers subqueries, CTEs, semi-joins and anti-joins, and the `NOT IN` trap.

## Three kinds of subquery

| Kind | Where it goes | Rule |
|---|---|---|
| Scalar | `SELECT` list or a comparison | Must return one column and at most one row. Zero rows gives `NULL` |
| Row set | `IN`, `EXISTS`, `ANY`, `ALL` | Tests membership or existence; returns a Boolean |
| Derived table | `FROM (SELECT ...) AS t` | Behaves like a temporary table for this one query |

- A scalar subquery that returns two rows fails at run time with
  `more than one row returned by a subquery used as an expression`. It may work on test data and break in
  production. Aggregate inside it (`MAX`, `COUNT`) or add a unique filter.
- A **correlated** subquery refers to the outer row, as in
  `(SELECT MAX(amount) FROM orders o WHERE o.customer_id = c.customer_id)`. Read it as "for each customer".
  The planner can often turn it into a join, so don't promise it runs once per row.
- PostgreSQL 16 and later let a derived table in `FROM` omit its alias. MySQL and SQL Server require one, so
  always write it in an interview.

## CTEs: readability first

A `WITH` clause (a common table expression) names a step of the query. Use CTEs to show your stages: filter,
aggregate, rank, then select. Interviewers can follow a query read top to bottom.

```sql
WITH paid AS (
  SELECT customer_id, amount FROM orders WHERE status = 'paid'
),
totals AS (
  SELECT customer_id, SUM(amount) AS spend FROM paid GROUP BY customer_id
)
SELECT * FROM totals WHERE spend > 100;
```

**Follow-up: "Is a CTE slower than a subquery?"** A strong answer: since PostgreSQL 12, a non-recursive CTE with
no side effects that is referenced **once** is folded into the main query, so it plans like a subquery. A CTE
referenced more than once is computed once and stored. You can force either choice with `AS MATERIALIZED` or
`AS NOT MATERIALIZED`. Older PostgreSQL versions always materialised CTEs, which is where the "CTEs are an
optimisation fence" advice comes from.

`WITH RECURSIVE` walks hierarchies such as an org chart or category tree. Mention it when the prompt has a
parent-child column.

## Semi-joins: `IN` and `EXISTS`

"Customers who have at least one order" is a **semi-join**: keep each left row once if a match exists.

- `WHERE c.customer_id IN (SELECT customer_id FROM orders)` and
  `WHERE EXISTS (SELECT 1 FROM orders o WHERE o.customer_id = c.customer_id)` both return each customer once.
- A plain `JOIN` returns a customer once **per order**. Adding `DISTINCT` to fix that hides the real problem and
  costs a sort or hash.
- **"Which is faster, `IN` or `EXISTS`?"** In PostgreSQL the planner usually turns both into the same semi-join
  plan. Say you would check `EXPLAIN` rather than rely on folklore. Choose the one that reads best.

## Anti-joins and the `NOT IN` trap

"Customers with **no** orders" is an **anti-join**. Three correct forms:

1. `WHERE NOT EXISTS (SELECT 1 FROM orders o WHERE o.customer_id = c.customer_id)`. The usual best choice: it is
   null-safe and states the intent.
2. `LEFT JOIN orders o ON o.customer_id = c.customer_id WHERE o.order_id IS NULL`. Test a column that can't be
   null in a matched row, such as the primary key.
3. `SELECT customer_id FROM customers EXCEPT SELECT customer_id FROM orders`. Set-based; it removes duplicates
   and can only return the compared columns.

The broken form is `WHERE c.customer_id NOT IN (SELECT customer_id FROM orders)`. If the subquery returns even
one `NULL`, the result is empty. `2 NOT IN (1, NULL)` means `2 <> 1 AND 2 <> NULL`, which is `true AND unknown`,
which is unknown. `WHERE` keeps only rows that are true. This rule is standard SQL, so it bites in MySQL and
SQL Server too.

**Traps to name aloud:** `NOT IN` over a nullable column; a condition such as `o.status = 'paid'` in `WHERE`
instead of `ON`, which turns a `LEFT JOIN` back into an inner join; a scalar subquery that can return two rows.

## Worked example

One order is a guest checkout with no customer, so `orders.customer_id` contains a `NULL`.

```sql
CREATE TABLE customers (
  customer_id int PRIMARY KEY,
  name        text NOT NULL
);
CREATE TABLE orders (
  order_id    int PRIMARY KEY,
  customer_id int REFERENCES customers,   -- NULL for a guest checkout
  amount      numeric(10, 2) NOT NULL
);
INSERT INTO customers VALUES (1, 'Asha'), (2, 'Ben'), (3, 'Chen'), (4, 'Dina');
INSERT INTO orders VALUES
  (10, 1, 25.00), (11, 1, 40.00), (12, 3, 15.00), (13, NULL, 99.00);
```

Run the three anti-joins side by side:

```sql
SELECT 'NOT IN' AS method, count(*) AS customers, string_agg(c.name, ', ' ORDER BY c.name) AS names
FROM customers c
WHERE c.customer_id NOT IN (SELECT o.customer_id FROM orders o)
UNION ALL
SELECT 'NOT EXISTS', count(*), string_agg(c.name, ', ' ORDER BY c.name)
FROM customers c
WHERE NOT EXISTS (SELECT 1 FROM orders o WHERE o.customer_id = c.customer_id)
UNION ALL
SELECT 'LEFT JOIN ... IS NULL', count(*), string_agg(c.name, ', ' ORDER BY c.name)
FROM customers c
LEFT JOIN orders o ON o.customer_id = c.customer_id
WHERE o.order_id IS NULL
ORDER BY customers, method;
```

Expected result:

```text
 method                | customers | names
-----------------------+-----------+-----------
 NOT IN                |         0 | NULL
 LEFT JOIN ... IS NULL |         2 | Ben, Dina
 NOT EXISTS            |         2 | Ben, Dina
```

- `NOT IN` returns no customers, because the guest order's `NULL` makes every comparison unknown.
  `string_agg` over zero rows is `NULL`.
- The fix for `NOT IN` is `WHERE o.customer_id IS NOT NULL` inside the subquery. Better still, use `NOT EXISTS`.
- On the same data, `JOIN orders` returns Asha twice (she has two orders), while `IN` and `EXISTS` return her once.

## Interview questions

These answers were run on PostgreSQL 19.0 through PGlite 0.6.1, using the worked example's tables.

**Q: What does `customer_id > ALL (subquery)` return when the subquery returns no rows?**
Every row: `ALL` over an empty set is true, so all four customers came back. `= ANY` over an empty set is false and
returned none. And `ALL` has the same null problem as `NOT IN`: when the subquery returned only the guest order's
`NULL`, no customer was returned. Filtering `customer_id IS NOT NULL` inside it returned Dina, the only id above
every customer who ordered.

**Q: How do you get each customer's largest order, including customers with none?**
`LEFT JOIN LATERAL (SELECT amount FROM orders o WHERE o.customer_id = c.customer_id ORDER BY amount DESC LIMIT 1) o
ON true`. A `LATERAL` subquery can refer to the outer row, so it runs "per customer" and can use `ORDER BY` and
`LIMIT`. It returned Asha 40.00, Ben `NULL`, Chen 15.00 and Dina `NULL`. `CROSS JOIN LATERAL` returned only the 2
customers with orders. SQL Server spells these `OUTER APPLY` and `CROSS APPLY`.

**Q: Does `EXCEPT` treat nulls the way `=` does?**
No. `SELECT NULL EXCEPT SELECT NULL` returned 0 rows, because set operations treat two nulls as the same value,
while a join `ON x.a = y.a` between two nulls matched 0 rows. `EXCEPT` also removes duplicates: `(1, 1, 2) EXCEPT
SELECT 1` gave `2`, while `EXCEPT ALL` removed one `1` and gave `1, 2`.

**Q: Does it matter what you select inside `EXISTS`?**
No. `EXISTS` checks only whether a row exists, and never evaluates the select list: `EXISTS (SELECT 1/0 FROM
orders o WHERE o.customer_id = c.customer_id)` returned the 2 customers with orders and raised no division error.
`SELECT 1` is the convention; `SELECT *` is not slower.

**Q: A CTE runs `DELETE ... RETURNING *`, and the main query never reads it. Are rows deleted?**
Yes. `WITH gone AS (DELETE FROM orders WHERE amount < 20 RETURNING *) SELECT 1` deleted the 15.00 order, and the
table went from 4 rows to 3. PostgreSQL runs a data-modifying statement in `WITH` exactly once and to completion,
whether or not anything reads its output. Unlike a plain `SELECT` CTE, it is never folded away.

**Q: How do you stop a `WITH RECURSIVE` query from looping forever on a cycle?**
With a cycle in a manager chain (4 → 3 → 2 → 1 → 4), adding `CYCLE id SET is_cycle USING path` (PostgreSQL 14 and
later) returned the four people, then one row with `is_cycle` true and the path `{(4),(3),(2),(1),(4)}`, and
stopped. Using `UNION` instead of `UNION ALL` also stopped, after 4 rows, because it discards rows already seen;
that works only when a repeated row is exactly identical. Otherwise, carry a depth column and limit it.

## Practise it

**Practice:** Return every customer whose orders all have an amount over 20, including how you treat customers
with no orders. Write it once with `NOT EXISTS` and once with `GROUP BY ... HAVING`, and say which you'd present.

## References
- [Subquery expressions: `EXISTS`, `IN`, `NOT IN`](https://www.postgresql.org/docs/current/functions-subquery.html)
- [`WITH` queries (common table expressions)](https://www.postgresql.org/docs/current/queries-with.html)
- [`SELECT`: `FROM` items, `UNION`, `EXCEPT`](https://www.postgresql.org/docs/current/sql-select.html)
