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

Use `ROW_NUMBER` for exactly one ordered position per row, `RANK` when ties should share a rank and leave gaps, and `DENSE_RANK` when ties share a rank without gaps. A second ordering column makes tie behavior deterministic.

## Practise it

**Practice:** Return the highest-paid employee in each department. Decide how you want ties handled before choosing the function.