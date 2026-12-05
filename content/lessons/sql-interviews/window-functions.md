**Baseline:** PostgreSQL 19.0 (run through PGlite 0.6.1); the window functions are standard SQL. **Prerequisites:**
steps 1 and 2: reading the grain of each table, joins and `GROUP BY`.

## What interviewers check
- You can say what a window function is, and how it differs from `GROUP BY`.
- You pick `ROW_NUMBER`, `RANK` or `DENSE_RANK` on purpose, because each treats ties differently.
- You know that a window result cannot be filtered in `WHERE`, and write the top-N-per-group pattern without help.
- You can use an aggregate as a window function, for example to show each row's share of its group's total.

## Window functions keep the rows
A window function calculates across related rows while keeping each row in the result. `GROUP BY` collapses each
group to one row; a window function adds a column to every row instead. `PARTITION BY` defines the group, and
`ORDER BY` defines its sequence.

```sql
SELECT
  employee_id,
  department_id,
  salary,
  ROW_NUMBER() OVER (
    PARTITION BY department_id
    ORDER BY salary DESC, employee_id
  ) AS rank_in_department
FROM employees;
```

Without `PARTITION BY`, the whole result is one partition. When several columns use the same window, name it once
with a `WINDOW` clause, as the worked example does, and refer to it with `OVER w`.

## Ranking and ties
Use `ROW_NUMBER` for exactly one ordered position per row, `RANK` when ties should share a rank and leave gaps,
and `DENSE_RANK` when ties share a rank without gaps. A second ordering column makes tie behaviour deterministic:
without it, which of two tied rows gets `ROW_NUMBER` 2 is up to the database, and can change between runs.

| Salaries | `ROW_NUMBER` | `RANK` | `DENSE_RANK` |
|---|---|---|---|
| 900, 800, 800, 700 | 1, 2, 3, 4 | 1, 2, 2, 4 | 1, 2, 2, 3 |

The question decides the function. "The highest-paid employee per department, one row each" is `ROW_NUMBER`. "Everyone
who earns the top salary in their department" is `RANK` (or `DENSE_RANK`) `= 1`. "The three highest distinct
salaries" is `DENSE_RANK <= 3`. Say which one you chose and why: interviewers ask about ties on purpose.

## Top N per group
Window functions are evaluated after `WHERE`, `GROUP BY` and `HAVING`, so `WHERE rank = 1` cannot see them.
Compute the rank in a CTE or subquery, then filter the outer query. Snowflake, BigQuery, Databricks and DuckDB also
offer `QUALIFY` for this; PostgreSQL 19 does not, and the CTE works everywhere.

## Aggregates over a window
Any aggregate can be a window function. `SUM(salary) OVER (PARTITION BY department_id)` puts the department's total
on every row of that department, so each salary can be compared with it without a join back to a grouped
subquery. With an `ORDER BY` inside `OVER`, the same `SUM` becomes a running total; that, the frame that controls
it, and `LAG`/`LEAD` are step 6, "Running totals, frames and gaps-and-islands".

## Worked example
Two departments. In department 10, two employees tie on 800; in department 20, two tie for the top salary:

```sql
CREATE TABLE employees (employee_id int PRIMARY KEY, department_id int NOT NULL, salary int NOT NULL);
INSERT INTO employees VALUES
  (1, 10, 900), (2, 10, 800), (3, 10, 800), (4, 10, 700),
  (5, 20, 1000), (6, 20, 1000), (7, 20, 600);
```

The three ranking functions side by side:

```sql
SELECT
  employee_id,
  department_id,
  salary,
  ROW_NUMBER() OVER (PARTITION BY department_id ORDER BY salary DESC, employee_id) AS row_number,
  RANK()       OVER w AS rank,
  DENSE_RANK() OVER w AS dense_rank
FROM employees
WINDOW w AS (PARTITION BY department_id ORDER BY salary DESC)
ORDER BY department_id, salary DESC, employee_id;
```

Everyone paid the top salary in their department (ties included), then each salary's share of its department's
payroll:

```sql
WITH ranked AS (
  SELECT employee_id, department_id, salary,
         RANK() OVER (PARTITION BY department_id ORDER BY salary DESC) AS rnk
  FROM employees
)
SELECT department_id, employee_id, salary
FROM ranked
WHERE rnk = 1
ORDER BY department_id, employee_id;

SELECT
  employee_id,
  department_id,
  salary,
  SUM(salary) OVER (PARTITION BY department_id) AS department_total,
  ROUND(100.0 * salary / SUM(salary) OVER (PARTITION BY department_id), 1) AS pct_of_department
FROM employees
ORDER BY department_id, employee_id;
```

Expected result:

```text
 employee_id | department_id | salary | row_number | rank | dense_rank
-------------+---------------+--------+------------+------+------------
           1 |            10 |    900 |          1 |    1 |          1
           2 |            10 |    800 |          2 |    2 |          2
           3 |            10 |    800 |          3 |    2 |          2
           4 |            10 |    700 |          4 |    4 |          3
           5 |            20 |   1000 |          1 |    1 |          1
           6 |            20 |   1000 |          2 |    1 |          1
           7 |            20 |    600 |          3 |    3 |          2

 department_id | employee_id | salary
---------------+-------------+--------
            10 |           1 |    900
            20 |           5 |   1000
            20 |           6 |   1000

 employee_id | department_id | salary | department_total | pct_of_department
-------------+---------------+--------+------------------+-------------------
           1 |            10 |    900 |             3200 |              28.1
           2 |            10 |    800 |             3200 |              25.0
           3 |            10 |    800 |             3200 |              25.0
           4 |            10 |    700 |             3200 |              21.9
           5 |            20 |   1000 |             2600 |              38.5
           6 |            20 |   1000 |             2600 |              38.5
           7 |            20 |    600 |             2600 |              23.1
```

In department 10, the tied employees share rank 2. `RANK` then skips to 4; `DENSE_RANK` continues with 3. Filtering
`rank = 1` can return several rows per department, as it does for department 20; `row_number = 1` always returns
one. Every row of the last query keeps its own salary and also sees its department's total, which `GROUP BY`
alone cannot give you.

## Interview questions

These answers were run on PostgreSQL 19.0 through PGlite 0.6.1, using the worked example's `employees` table.

**Q: How does `NTILE(4)` split 10 rows?**
Into buckets of 3, 3, 2 and 2 rows. When the rows don't divide evenly, the first buckets get one extra row each.
Say this when a question asks for quartiles, because `NTILE` buckets are equal in **row count**, not in value: two
equal values can land in different buckets.

**Q: How do you return one page of results and the total count in one query?**
Add `COUNT(*) OVER ()`. The empty window is the whole result after `WHERE`, so department 10 returned 2 rows with
`LIMIT 2`, each carrying `total` 4. Window functions run before `LIMIT`, so the count isn't cut down by the page.
On a large table it still counts every matching row, so it costs as much as a separate `COUNT(*)`.

**Q: How do you show each group's share of the grand total after `GROUP BY`?**
Nest the aggregate in a window: `SUM(salary) / SUM(SUM(salary)) OVER ()`. The inner `SUM` is the group total, and
the window adds up those totals. Department 10 came to 55.2% and department 20 to 44.8% (of 5,800). Here the
division is exact even with `100`, because `SUM` of an `int` is a `bigint` and `SUM` of a `bigint` is `numeric`.
Without the nesting it isn't: `salary / SUM(salary) OVER (PARTITION BY department_id)` divides an `int` by a
`bigint` and gave 0 on every row, and `100 * salary / ...` gave 28, 25, 25, 21. Multiply by `100.0` (or cast to
`numeric`) whenever both sides are integers.

**Q: What's the difference between `PERCENT_RANK` and `CUME_DIST`?**
For department 10 ordered by salary, `PERCENT_RANK` gave 0, 0.333, 0.333 and 1: `(rank - 1) / (rows - 1)`, so the
first row is always 0. `CUME_DIST` gave 0.25, 0.75, 0.75 and 1: the share of rows at or below this value,
including ties, so the last row is always 1. Use `CUME_DIST` for "what fraction earns at most this much".

**Q: Can you count distinct values over a window?**
Not in PostgreSQL: `COUNT(DISTINCT salary) OVER (...)` failed with `DISTINCT is not implemented for window
functions`. One workaround: the highest `DENSE_RANK` in a partition is its number of distinct values, which gave 3
for department 10 and 2 for department 20 (null values would count as one more). Otherwise, count in a grouped
subquery and join it back.

**Q: Why did `LAST_VALUE(salary) OVER (PARTITION BY department_id ORDER BY salary DESC)` return each row's own salary?**
Because with an `ORDER BY`, the default frame ends at the current row (and its ties), so the "last" row is the
current one: it returned 900, 800, 800, 700. Adding `ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING`
gave 700 on every row. Frames are step 6; the simpler fix is `FIRST_VALUE` with the opposite sort order.

## Practise it
**Practice:** Return the highest-paid employee in each department. Decide how you want ties handled before choosing the function.

- Return exactly one employee per department, breaking ties by the lowest `employee_id`, without `ROW_NUMBER`. Then
  explain why `ROW_NUMBER` is easier to read.
- Return the second-highest distinct salary per department. Which ranking function, and what should a department
  with one distinct salary return?
- Add a column with each employee's salary minus their department's average, using one window function and no join.
- Rewrite the top-earner query with `QUALIFY` as you would in Snowflake or BigQuery, and explain why it fails in
  PostgreSQL.

## References
- [Window functions tutorial (PostgreSQL)](https://www.postgresql.org/docs/current/tutorial-window.html)
- [Window function calls (PostgreSQL)](https://www.postgresql.org/docs/current/sql-expressions.html#SYNTAX-WINDOW-FUNCTIONS)
