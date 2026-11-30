## NULLs and query review

`NULL` means unknown or missing, so compare it with `IS NULL` rather than `= NULL`. Most comparisons involving null produce an unknown result, which a `WHERE` clause does not keep. `COALESCE(value, fallback)` is useful when a specific display or calculation default is appropriate.

Before finishing, test a row with no related record, duplicate values, a null value, and an empty result. Check that grouping and ordering match the prompt and that your joins do not silently remove required rows.

Avoid adding a default just to hide missing data; explain why the fallback makes sense for the requirement.

## Practise it

**Practice:** Review your customer-order query with a customer who has no orders and explain why that row is or is not returned.