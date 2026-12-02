**Baseline:** PostgreSQL 19.0 (run through PGlite 0.6.1). **Prerequisites:** window functions and ranking (step 3).

Ranking is the first window-function question. The next ones are running totals, moving averages, "compare with
the previous row" and "find the streaks". All of them depend on one idea that many candidates skip: the **frame**.

## The frame decides which rows a window sees

An aggregate used as a window function, such as `SUM(...) OVER (...)`, adds up the rows in its frame. The frame
sits inside the partition and moves with the current row.

- **No `ORDER BY` in the window:** the frame is the whole partition. `SUM(amount) OVER ()` is the grand total on
  every row.
- **With `ORDER BY` and no frame clause:** the default is `RANGE BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW`.
  `RANGE` includes the current row's **peers**: every row with the same `ORDER BY` value.
- **`ROWS`** counts physical rows. `ROWS BETWEEN 2 PRECEDING AND CURRENT ROW` is the current row plus the two
  before it.
- **`RANGE` with an offset** works on values: `RANGE BETWEEN INTERVAL '2 days' PRECEDING AND CURRENT ROW` covers
  a 3-day window of dates, however many rows that is. It needs exactly one `ORDER BY` column. SQL Server only
  allows `UNBOUNDED` and `CURRENT ROW` with `RANGE`.

**The tie trap.** With two payments on 2 March (20 and 30) and a 10 on 1 March,
`SUM(amount) OVER (ORDER BY paid_on)` shows **60 on both 2 March rows**: the peers are added together. A strong
answer says so and fixes it with a unique tie-breaker and an explicit frame:

```sql
SUM(amount) OVER (
  ORDER BY paid_on, payment_id
  ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW
) AS running_total
```

That gives 30 and then 60. Which one is right depends on the question: "total at the end of each day" wants the
peer behaviour; "balance after each payment" wants `ROWS`.

**`LAST_VALUE` trap.** With the default frame, `LAST_VALUE(x) OVER (ORDER BY ...)` returns the current row (or its
last peer), not the last row of the partition. Use
`ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING`, or `FIRST_VALUE` with the order reversed.

## Moving averages

`AVG(amount) OVER (ORDER BY paid_on, payment_id ROWS BETWEEN 2 PRECEDING AND CURRENT ROW)` is a 3-row moving
average. Points to raise:

- The first rows average fewer values (row 1 averages only itself). Say whether to show them or null them out.
- `ROWS` counts rows, not days. If a day is missing, a "7-day" average quietly covers more than 7 days. Use
  `RANGE` with an interval, or fill the missing days first (next lesson).
- On the same payments, the last row's 3-row average is 40.00 (30, 40, 50), but its 3-day `RANGE` average is
  45.00, because 3 March has no payment.

## `LAG` and `LEAD`

`LAG(x)` reads the previous row in the window order; `LEAD(x)` reads the next. Both take an offset and a
default: `LAG(amount, 1, 0)` gives 0 instead of `NULL` on the first row.

- Day-over-day change: `amount - LAG(amount) OVER (ORDER BY day)`.
- Percentage change: divide by `NULLIF(LAG(amount) OVER (...), 0)` so a zero doesn't raise a division error.
- `LAG` and `LEAD` ignore the frame; they always look at the partition in order.

**Filtering on a window result.** Window functions run after `WHERE`, `GROUP BY` and `HAVING`, so
`WHERE ROW_NUMBER() OVER (...) = 1` is an error: "window functions are not allowed in WHERE". Compute it in a CTE
or subquery and filter outside. PostgreSQL has no `QUALIFY` clause (Snowflake, BigQuery and DuckDB do).

## Gaps and islands

"Find each user's login streaks" is a gaps-and-islands problem. An **island** is a run of consecutive values.
Two standard techniques:

1. **Subtract a row number.** For consecutive days, `login_day - ROW_NUMBER()` is the same date for every day in
   a run, so it labels the island. Group by it. This needs one row per user per day: deduplicate first.
2. **Flag and sum.** Mark a row with 1 when it starts a new island (`LAG` shows a gap), else 0. A running `SUM` of
   the flags numbers the islands. This works for any "new group when ..." rule, such as sessions with a
   30-minute timeout.

In PostgreSQL, `date - integer` gives a date, but `ROW_NUMBER()` returns `bigint`, and `date - bigint` doesn't
exist. Cast it with `::int`.

## Worked example

```sql
CREATE TABLE logins (
  user_id   int  NOT NULL,
  login_day date NOT NULL,
  PRIMARY KEY (user_id, login_day)
);
INSERT INTO logins VALUES
  (1, '2026-03-01'), (1, '2026-03-02'), (1, '2026-03-03'),
  (1, '2026-03-05'), (1, '2026-03-06'),
  (1, '2026-03-09'),
  (2, '2026-03-02'), (2, '2026-03-04'), (2, '2026-03-05');
```

Label each run of consecutive days, then collapse each run into one row:

```sql
WITH numbered AS (
  SELECT
    user_id,
    login_day,
    login_day - ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY login_day)::int AS island
  FROM logins
)
SELECT
  user_id,
  MIN(login_day) AS streak_start,
  MAX(login_day) AS streak_end,
  COUNT(*)       AS days
FROM numbered
GROUP BY user_id, island
ORDER BY user_id, streak_start;
```

Expected result:

```text
 user_id | streak_start | streak_end | days
---------+--------------+------------+------
       1 | 2026-03-01   | 2026-03-03 |    3
       1 | 2026-03-05   | 2026-03-06 |    2
       1 | 2026-03-09   | 2026-03-09 |    1
       2 | 2026-03-02   | 2026-03-02 |    1
       2 | 2026-03-04   | 2026-03-05 |    2
```

For user 1, the first three days get row numbers 1, 2 and 3, so `island` is 2026-02-28 for all three. 5 March is
row 4, so its `island` jumps to 2026-03-01: a new streak. The `island` value itself means nothing; only equality
matters. For "longest streak per user", rank these rows by `days` and keep rank 1.

**Tests to say aloud:** a user with one login, two logins on the same day (the primary key prevents it here), a
streak across a month end, and a user with no logins at all.

## Practise it

**Practice:** Given `daily_revenue(day, amount)` with some days missing, return each day's amount, the change from
the previous row, and a 7-day moving average. Explain why `ROWS BETWEEN 6 PRECEDING AND CURRENT ROW` gives the
wrong answer here and write the `RANGE` version.

## References
- [Window function calls and frame clauses](https://www.postgresql.org/docs/current/sql-expressions.html#SYNTAX-WINDOW-FUNCTIONS)
- [Window functions (`LAG`, `LEAD`, `FIRST_VALUE`, `LAST_VALUE`)](https://www.postgresql.org/docs/current/functions-window.html)
- [Tutorial: window functions](https://www.postgresql.org/docs/current/tutorial-window.html)
