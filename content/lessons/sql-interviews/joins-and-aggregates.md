## Joins and aggregates

An **INNER JOIN** keeps matching rows; a **LEFT JOIN** preserves every row from its left side and fills unmatched columns with `NULL`. Put filters on the right-hand table in the `ON` clause when unmatched left rows must remain.

`GROUP BY` creates one result row per group. Filter individual rows with `WHERE` before grouping and groups with `HAVING` afterwards. `COUNT(*)` counts rows; `COUNT(column)` skips nulls. After a `LEFT JOIN`, count a column from the right-hand table, such as `COUNT(o.order_id)`: a customer with no orders still has one null-filled row, so `COUNT(*)` reports 1 where `COUNT(o.order_id)` reports 0.

Check for duplicate multiplication before trusting a count. If each customer has many orders and many support tickets, joining both child tables directly can inflate both aggregates.

## Practise it

**Practice:** Return every customer and their order count, including customers with no orders.