## Design the APIs and data

Choose a small set of user-facing operations, then make the data model support them. Describe request and response shapes, identifiers, ownership, and the reads and writes each operation performs.

For each major entity, ask how it is created, read, updated, and deleted. Consider uniqueness, access control, pagination, and what happens when the same request is retried. Avoid adding a database or cache before explaining the access pattern it serves.

The API and schema should tell the same story. If the requirements include search or ordering, explain how the chosen model supports it.

## Practise it

**Practice:** Sketch create, fetch, and delete APIs plus a minimal data model for a URL shortener.