**Baseline:** PostgreSQL 19.0 (run through PGlite 0.6.1); the ideas apply to any SQL database.
**Prerequisites:** step 1, reading the grain of each table.

## What interviewers check

"Each customer with their order count and total spend" is the most common SQL screen question. It tests whether
you:

- choose `INNER` or `LEFT JOIN` from the requirement, not by habit;
- know what `COUNT(*)`, `COUNT(column)` and `SUM` do with the null-filled rows of an outer join;
- put each filter in the right clause: `ON`, `WHERE` or `HAVING`;
- spot **fan-out**: two one-to-many joins that multiply each other's rows.

## Joins decide which rows survive

- **`INNER JOIN`** keeps only rows with a match on both sides.
- **`LEFT JOIN`** keeps every row on the left and fills the right-hand columns with `NULL` where nothing matches.
  Use it whenever the prompt says "each" or "including those with none".

A filter on the right-hand table changes meaning with its position. In `ON` (`LEFT JOIN orders o ON
o.customer_id = c.customer_id AND o.status = 'paid'`), it limits which orders match, and every customer stays. In
`WHERE` (`WHERE o.status = 'paid'`), it removes the null-filled rows, so the `LEFT JOIN` behaves like an inner
join.

## Aggregates and the grain

`GROUP BY` produces one row per group. **`WHERE`** filters rows before grouping; **`HAVING`** filters groups after.
Every selected column must be grouped or aggregated. PostgreSQL also accepts other columns of a table whose primary
key is in `GROUP BY`.

| Expression | Counts or adds | For a customer with no orders, after a `LEFT JOIN` |
|---|---|---|
| `COUNT(*)` | Rows | 1, because the null-filled row is still a row |
| `COUNT(o.order_id)` | Non-null values | 0 |
| `SUM(o.amount)` | Non-null values | `NULL`, not 0. Wrap it in `COALESCE(..., 0)` if 0 is what the prompt means |

## Fan-out: when joins multiply

If a customer has 2 orders and 3 support tickets, joining both tables to the customer gives 2 × 3 = 6 rows. Every
count and sum over those rows is inflated. `COUNT(DISTINCT o.order_id)` repairs a count but not a sum, because two
different orders can have the same amount.

The reliable fix is to **aggregate each child table to the parent's grain first**, then join the one-row-per-
customer results.

### Weak and strong answers

**Weak:** one query joining customers, orders and tickets, grouped by customer, using `COUNT(*)`.

**Strong:** "Orders and tickets are both one-to-many from customers, so joining both would multiply the rows.
I'll aggregate orders per customer and tickets per customer separately, then `LEFT JOIN` both to customers, so
everyone appears. I'll use `COALESCE` for 0, because no orders really means zero spend here."

## Worked example

Asha has 2 orders and 3 tickets, Ben has 1 ticket and no orders, and Chen has 1 order and no tickets.

```sql
CREATE TABLE customers (customer_id int PRIMARY KEY, name text NOT NULL);
CREATE TABLE orders    (order_id int PRIMARY KEY, customer_id int NOT NULL REFERENCES customers,
                        amount numeric(10, 2) NOT NULL);
CREATE TABLE tickets   (ticket_id int PRIMARY KEY, customer_id int NOT NULL REFERENCES customers);
INSERT INTO customers VALUES (1, 'Asha'), (2, 'Ben'), (3, 'Chen');
INSERT INTO orders  VALUES (10, 1, 25.00), (11, 1, 40.00), (12, 3, 15.00);
INSERT INTO tickets VALUES (90, 1), (91, 1), (92, 1), (93, 2);

-- Wrong: two one-to-many joins multiply each other (fan-out)
SELECT c.name,
       count(*)           AS joined_rows,
       count(o.order_id)  AS orders,
       sum(o.amount)      AS spend,
       count(t.ticket_id) AS tickets
FROM customers c
LEFT JOIN orders  o ON o.customer_id = c.customer_id
LEFT JOIN tickets t ON t.customer_id = c.customer_id
GROUP BY c.customer_id, c.name
ORDER BY c.customer_id;

-- Right: aggregate each child to one row per customer, then join
SELECT c.name,
       coalesce(o.orders, 0)  AS orders,
       coalesce(o.spend, 0.00) AS spend,
       coalesce(t.tickets, 0) AS tickets
FROM customers c
LEFT JOIN (SELECT customer_id, count(*) AS orders, sum(amount) AS spend
           FROM orders GROUP BY customer_id) o ON o.customer_id = c.customer_id
LEFT JOIN (SELECT customer_id, count(*) AS tickets
           FROM tickets GROUP BY customer_id) t ON t.customer_id = c.customer_id
ORDER BY c.customer_id;
```

Expected result:

```text
 name | joined_rows | orders | spend  | tickets
------+-------------+--------+--------+---------
 Asha |           6 |      6 | 195.00 |       6
 Ben  |           1 |      0 | NULL   |       1
 Chen |           1 |      1 |  15.00 |       0

 name | orders | spend | tickets
------+--------+-------+---------
 Asha |      2 | 65.00 |       3
 Ben  |      0 |  0.00 |       1
 Chen |      1 | 15.00 |       0
```

- **Asha, first query:** 2 orders × 3 tickets = 6 joined rows, so she shows 6 orders, 6 tickets and three times her
  real spend of 65.00.
- **Ben, first query:** his single row is null-filled on the orders side, so `count(o.order_id)` is 0 while
  `count(*)` would say 1, and `sum` is `NULL`.
- **Second query:** each derived table has one row per customer, so the joins can't multiply anything. Step 5
  writes the same idea with CTEs, which read better as queries grow.

## Traps

- **A right-table filter in `WHERE`**, which silently drops the customers you meant to keep.
- **"Fixing" duplicates with `DISTINCT`** without finding which join caused them.
- **`SUM` of nothing is `NULL`**, not 0. Decide what the prompt wants.

## Interview questions

These answers were run on PostgreSQL 19.0 through PGlite 0.6.1, using the worked example's tables plus a small
`ratings (product, stars)` table.

**Q: How do you count several conditions in one pass?**
Add a `FILTER` clause to each aggregate: `count(*) FILTER (WHERE amount > 20)` gave 2 of the 3 orders, and
`sum(amount) FILTER (WHERE customer_id = 1)` gave Asha's 65.00, in the same query. `FILTER` is standard SQL;
databases without it use `SUM(CASE WHEN ... THEN 1 ELSE 0 END)`, which gives the same result.

**Q: A product has ratings 10, `NULL` and 20. What is its average?**
`avg(stars)` returned 15, because aggregates skip nulls: it divided 30 by the 2 non-null ratings. Dividing the sum
by `count(*)` gave 10, counting the missing rating as a zero. Neither is wrong; say which one the question means,
and use `coalesce(stars, 0)` inside `avg` if a missing rating should count as 0.

**Q: An aggregate query matches no rows. How many rows does it return?**
It depends on `GROUP BY`. Without it, `SELECT count(*), sum(amount) ... WHERE amount > 1000` returned **one** row,
`0` and `NULL`, because the whole input is one group, even when empty. With `GROUP BY customer_id`, the same filter
returned **no** rows, because there are no groups. Code that reads "the first row" must handle both.

**Q: Can you use a `SELECT` alias in `WHERE`, `GROUP BY` or `HAVING`?**
Only in `GROUP BY` and `ORDER BY` in PostgreSQL. `WHERE doubled > 50` failed with `column "doubled" does not exist`,
because `WHERE` runs before the `SELECT` list is computed, and `HAVING n > 1` failed the same way. `GROUP BY parity`
worked. Repeat the expression (`HAVING count(*) > 1`), or compute it in a subquery or CTE. MySQL also accepts
aliases in `HAVING`, so don't rely on it if the query must be portable.

**Q: How does `GROUP BY` treat null keys?**
All nulls form **one** group, although `NULL = NULL` isn't true: ratings with no product came back as a single row
with a count of 2. `GROUP BY` and `DISTINCT` compare values as "not distinct", like set operations do. Label that
group (`coalesce(product, 'unknown')`) so the result doesn't look like a missing value.

**Q: How do you add subtotals and a grand total to an aggregate?**
`GROUP BY ROLLUP (c.name, o.order_id)` returned each order, a subtotal row per customer (Asha 65.00, Chen 15.00)
with `NULL` in `order_id`, and a grand total of 80.00 with `NULL` in both. Use `GROUPING(c.name)`, which was 1 on
the total row, to tell a subtotal's `NULL` from a real null and label it `TOTAL`. `CUBE` and `GROUPING SETS` give
other combinations.

## Practise it

**Practice:** Using the tables above, return every customer with their number of orders over 20.00, including
customers with none. Write it once with the amount filter in `ON` and once in `WHERE`, predict both results before
running them, and explain the difference in one sentence.

## References
- [Joined tables (`FROM` clause)](https://www.postgresql.org/docs/current/queries-table-expressions.html)
- [Aggregate functions (tutorial): `WHERE` versus `HAVING`](https://www.postgresql.org/docs/current/tutorial-agg.html)
- [Aggregate functions: `count`, `sum`](https://www.postgresql.org/docs/current/functions-aggregate.html)
