**Baseline:** PostgreSQL 19.0 (run through PGlite 0.6.1); the window functions are standard SQL.

## Window functions

A window function calculates across related rows while keeping each row in the result. `PARTITION BY` defines the group, and `ORDER BY` defines its sequence.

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

Use `ROW_NUMBER` for exactly one ordered position per row, `RANK` when ties should share a rank and leave gaps, and `DENSE_RANK` when ties share a rank without gaps. A second ordering column makes tie behaviour deterministic.

## Worked example

Four employees in one department, two of them on the same salary:

```sql
CREATE TABLE employees (employee_id int PRIMARY KEY, department_id int NOT NULL, salary int NOT NULL);
INSERT INTO employees VALUES (1, 10, 900), (2, 10, 800), (3, 10, 800), (4, 10, 700);
```

```sql
SELECT
  employee_id,
  salary,
  ROW_NUMBER() OVER (PARTITION BY department_id ORDER BY salary DESC, employee_id) AS row_number,
  RANK()       OVER w AS rank,
  DENSE_RANK() OVER w AS dense_rank
FROM employees
WINDOW w AS (PARTITION BY department_id ORDER BY salary DESC)
ORDER BY salary DESC, employee_id;
```

Expected result:

```text
 employee_id | salary | row_number | rank | dense_rank
-------------+--------+------------+------+------------
           1 |    900 |          1 |    1 |          1
           2 |    800 |          2 |    2 |          2
           3 |    800 |          3 |    2 |          2
           4 |    700 |          4 |    4 |          3
```

The tied employees share rank 2. `RANK` then skips to 4; `DENSE_RANK` continues with 3. Filtering `rank = 1` can return several rows per department; `row_number = 1` always returns one.

## Practise it

**Practice:** Return the highest-paid employee in each department. Decide how you want ties handled before choosing the function.
