## Goal
Connect a browser client to a Java API and define an observable delivery workflow.

## Study guide
Start with the API contract: resource names, request validation, response fields, status codes, and error shape. Include authentication and pagination behavior. API tests should check both success and rejection paths.

A frontend needs explicit loading, empty, success, and failure states. Keep server data and local interface state distinct. Real-time updates also need reconnection behavior and authorization; a WebSocket connection is not a substitute for access checks.

A delivery pipeline should build and test reproducibly before packaging and deployment. Configuration, database changes, health checks, and rollback behavior belong in the release plan.

## Practice
Connect a task dashboard to the service from the Spring guide. Support listing, creation, validation feedback, and retry after a failed request. Add a pipeline that builds both applications and runs API checks against a test environment.

## Self-review
Check expired sessions, an unavailable API, duplicate submissions, and an empty task list. Write deployment and rollback steps, with a way to verify that the deployed frontend reaches the intended API.