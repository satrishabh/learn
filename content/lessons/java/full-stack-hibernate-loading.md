## Goal
Persist related entities while making database access visible and predictable.

## Study guide
Describe relationship ownership, cardinality, and lifecycle before choosing mappings. Cascading an operation is a domain decision; deleting a parent should not accidentally delete independently owned data.

Lazy and eager loading influence when data is fetched, but neither is a universal performance solution. Inspect SQL for a concrete use case. A list endpoint that traverses related entities can cause repeated queries. Choose a fetch strategy for the endpoint and paginate deliberately.

Criteria queries provide a programmatic way to compose predicates. Keep filtering in the database when practical and return a response representation that does not expose persistence internals.

## Practice
Model authors and books. Implement a paginated book listing with author names and an optional title filter. Record the generated SQL and query count for one book and for a full page.

## Self-review
Test missing relationships, page boundaries, and deletion behavior. Explain transaction boundaries and show that query count does not grow by one extra lookup for every displayed book.