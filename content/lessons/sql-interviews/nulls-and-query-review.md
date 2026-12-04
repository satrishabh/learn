**Baseline:** PostgreSQL 19.0 (run through PGlite 0.6.1). **Prerequisites:** steps 1 to 3: grain, joins,
aggregates and window functions.

## What interviewers check

Many SQL screens plant a `NULL` in the data on purpose. Then they watch whether you:

- know that a comparison with `NULL` is **unknown**, not false, and that `WHERE` drops unknown rows;
- know which aggregates **skip** nulls, and what that does to an average;
- use `COALESCE`, `NULLIF` and `IS DISTINCT FROM` for a stated reason, not to hide data;
- **review** the finished query against a short checklist before saying "done".

## Three-valued logic

SQL conditions can be true, false or **unknown**. Any ordinary comparison with `NULL` is unknown: `rating = NULL`,
`rating <> 5` when `rating` is null, even `NULL = NULL`. `WHERE` and `HAVING` keep only rows where the condition is
**true**.

| You want | Write | Not |
|---|---|---|
| Rows where the value is missing | `rating IS NULL` | `rating = NULL`, which matches nothing |
| "Not 5", counting missing ratings as not 5 | `rating IS DISTINCT FROM 5` | `rating <> 5`, which drops nulls |
| Two nullable columns equal, nulls matching | `a IS NOT DISTINCT FROM b` | `a = b` |

The same rule makes `NOT IN` return nothing when its list contains a null. Step 5 covers that trap and its fix.

## Aggregates, defaults and division

- `count(*)` counts rows; `count(col)`, `sum`, `avg`, `min` and `max` **ignore** nulls.
- So `avg(rating)` is the average of the **rated** rows. If missing should count as 0, you must say so and
  compute it. That is rarely what anyone wants.
- `sum` or `avg` over zero non-null values returns `NULL`, not 0.
- `COALESCE(x, fallback)` returns the first non-null argument. Use it when the fallback is true for the business
  ("no orders means 0 spend"), not to make a column look tidy.
- `NULLIF(a, b)` returns `NULL` when `a = b`. `x / NULLIF(d, 0)` gives `NULL` instead of a division-by-zero error.

**Ordering:** PostgreSQL sorts nulls **last** in ascending order and **first** in descending order. A "top rated"
list with `ORDER BY avg_rating DESC` therefore starts with the products that have no rating. Add `NULLS LAST`.
Other databases differ: MySQL and SQL Server sort nulls first in ascending order.

## Worked example

Some reviews have text but no star rating.

```sql
CREATE TABLE reviews (
  review_id int PRIMARY KEY,
  product   text NOT NULL,
  rating    int              -- NULL: the customer wrote text but gave no star rating
);
INSERT INTO reviews VALUES (1, 'kettle', 5), (2, 'kettle', 3), (3, 'kettle', NULL),
                           (4, 'toaster', 4), (5, 'toaster', NULL), (6, 'lamp', NULL);

SELECT product,
       count(*)                                           AS reviews,
       count(rating)                                      AS rated,
       round(avg(rating), 2)                              AS avg_rating,
       round(sum(rating)::numeric / count(*), 2)          AS null_as_zero,
       count(*) FILTER (WHERE rating <> 5)                AS not_5,
       count(*) FILTER (WHERE rating IS DISTINCT FROM 5)  AS not_5_or_null,
       round(count(*) FILTER (WHERE rating = 5)::numeric
             / NULLIF(count(rating), 0), 2)               AS share_5_star
FROM reviews
GROUP BY product
ORDER BY avg_rating DESC, product;
```

Expected result:

```text
 product | reviews | rated | avg_rating | null_as_zero | not_5 | not_5_or_null | share_5_star
---------+---------+-------+------------+--------------+-------+---------------+--------------
 lamp    |       1 |     0 | NULL       | NULL         |     0 |             1 | NULL
 kettle  |       3 |     2 |       4.00 |         2.67 |     1 |             2 |         0.50
 toaster |       2 |     1 |       4.00 |         2.00 |     1 |             2 |         0.00
```

- **`lamp` comes first** in a descending sort because its average is `NULL`. `ORDER BY avg_rating DESC NULLS LAST,
  product` fixes it.
- **`avg_rating`** for the kettle is (5 + 3) / 2 = 4.00. Treating the missing rating as 0 gives 2.67, a different
  claim. Say which one the prompt means.
- **`not_5`** misses the unrated review; `IS DISTINCT FROM` counts it.
- **`share_5_star`** for the lamp would divide by zero. `NULLIF` turns that into `NULL`, which is honest: there
  is no share to report.
- **`FILTER (WHERE ...)`** is standard SQL and works in PostgreSQL. Elsewhere, write
  `sum(CASE WHEN ... THEN 1 ELSE 0 END)`.

## Review your query before you say "done"

Run through this list aloud. It takes a minute and catches most mistakes:

1. **Grain:** does the output have exactly one row per what the prompt asked for?
2. **Missing matches:** does a parent with no children still appear, with 0 or `NULL` as agreed?
3. **Nulls:** which columns can be null, and what does each `WHERE`, `JOIN` and aggregate do with them?
4. **Duplicates:** could a join multiply rows (step 2)?
5. **Ties and order:** is the `ORDER BY` deterministic, and are ties handled as asked (step 3)?
6. **Boundaries:** are date ranges half-open (`>= start AND < end`)?
7. **Empty input:** what does the query return if a table is empty?

## Traps

- **`<>` dropping null rows** that the prompt wanted counted.
- **`COALESCE` to hide a data problem**, such as turning a missing price into 0.
- **`avg` silently changing its denominator** when some values are null.

## Interview questions

Each answer was run on PostgreSQL 19.0 in PGlite 0.6.1, with three customers (Asha, Ben and Chen) and four orders:
Asha's `paid`, `refunded` and null-status orders, and Ben's `refunded` one.

**Q: `email` has a `UNIQUE` constraint. Can two users both have no email?**
Yes. Two rows with a null `email` inserted without error, because unique constraints treat nulls as distinct
from each other. If at most one row may have a missing email, declare `UNIQUE NULLS NOT DISTINCT` (PostgreSQL 15
and later). The second null insert then failed with `duplicate key value violates unique constraint`.

**Q: `rating int CHECK (rating BETWEEN 1 AND 5)`. Can `rating` be null?**
Yes. A check constraint rejects a row only when its condition is **false**; for a null rating it's unknown, so the
insert succeeded, while `6` failed with `violates check constraint "r_rating_check"`. If a rating is required,
add `NOT NULL` as well.

**Q: "Paid orders per customer, including customers with none." Why does this return only Asha?**
`... LEFT JOIN orders o ON o.customer_id = c.customer_id WHERE o.status = 'paid'`: Ben and Chen have no paid order,
so their rows come out of the join with nulls in `o`, and `WHERE` then drops them as unknown. That quietly turns
the outer join into an inner one. Put the condition in the join, `ON o.customer_id = c.customer_id AND o.status =
'paid'`, and the result is Asha 1, Ben 0, Chen 0.

**Q: How many distinct statuses are there?**
It depends on how you ask. `count(DISTINCT status)` returned 2, because it skips the null. `SELECT DISTINCT status`
returned 3 rows, and `GROUP BY status` made 3 groups, because those treat all nulls as one value. A filter is
different again: `status <> 'refunded'` matched 1 order, while `status IS DISTINCT FROM 'refunded'` matched 2,
including the null.

**Q: Building a display name, a null title wipes out the whole string. What are the options?**
`'Ms ' || NULL || ' Rao'` is null: the `||` operator returns null if either side is null. `concat('Ms ', NULL, '
Rao')` skips nulls but leaves a double space (`Ms  Rao`); `concat_ws(' ', 'Ms', NULL, 'Rao')` skips the null and
its separator, giving `Ms Rao`. `GREATEST(1, NULL, 3)` returned 3 because PostgreSQL ignores nulls there. Its
documentation notes that this deviates from the SQL standard, which returns null if any argument is null, as some
other databases do.

**Q: What does a total return when there are no rows?**
Without `GROUP BY`, an aggregate query returns exactly one row: `count(*)` was 0, while `sum(amount)` and
`max(amount)` were null. With `GROUP BY customer_id`, the same empty input returned **no rows** at all. If the report
needs 0, write `coalesce(sum(amount), 0)`. If it needs a row per customer even when there's nothing to sum, start
from the customers table and outer join.

## Practise it

**Practice:** Take your "each customer and their order count" query from step 2. Add a customer with no orders and
an order whose `amount` is `NULL`. Predict the output of `count(*)`, `count(o.amount)`, `sum(o.amount)` and
`avg(o.amount)` for each customer, run it, and explain every difference in one sentence. Then run the review
checklist on the query.

## References
- [Comparison functions and operators: `IS DISTINCT FROM`, `IS NULL`](https://www.postgresql.org/docs/current/functions-comparison.html)
- [Conditional expressions: `COALESCE`, `NULLIF`, `CASE`](https://www.postgresql.org/docs/current/functions-conditional.html)
- [Aggregate functions and `FILTER`](https://www.postgresql.org/docs/current/functions-aggregate.html)
- [Sorting rows: `NULLS FIRST` and `NULLS LAST`](https://www.postgresql.org/docs/current/queries-order.html)
