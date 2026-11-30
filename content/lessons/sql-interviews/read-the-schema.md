## Read the schema first

Before writing SQL, identify the table grain: what one row represents, which columns identify it, and how tables relate. Then state the exact output grain. Many incorrect answers return the right columns at the wrong level of detail.

Translate the prompt into a checklist: selected columns, filters, grouping, ordering, and whether rows with no match must remain. Check whether a join can multiply rows because either side has multiple matches.

Write a tiny example by hand when the relationship is unclear. It often reveals whether you need a join, aggregation, or subquery.

## Practise it

**Practice:** For a prompt asking for each customer and their order count, state the output grain and the join key before writing a query.