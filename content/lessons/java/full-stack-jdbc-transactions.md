## Goal
Make a multi-step database change succeed or fail as one unit.

## Study guide
Use parameterized statements for input values and close connections, statements, and result sets reliably. A transaction groups changes into an atomic operation: disable automatic commits when appropriate, commit on success, and roll back on failure. Do not hide the original failure if cleanup also fails.

Batching reduces repeated database interactions; it does not replace transaction design. Stored procedure calls use callable statements. A connection pool manages reusable connections, so return connections promptly and avoid leaking transaction state.

Indexes trade storage and write overhead for access paths. Inspect a query plan against representative data. Pagination needs a stable ordering; define how ties and concurrent inserts affect the result.

## Practice
Transfer an amount between two accounts in a test database. Validate the amount and available balance, update both accounts in one transaction, and deliberately fail after the first update.

## Self-review
Verify that failure leaves both balances unchanged. Test missing accounts and concurrent transfers. Explain the isolation or locking policy needed to prevent invalid balances.