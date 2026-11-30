## What CI/CD means

- **Continuous Integration**: every push is built and tested automatically, so bugs surface within minutes
- **Continuous Delivery**: every green build is deployable; release is a button click
- **Continuous Deployment**: every green build goes to production automatically

## Measure delivery

Key metrics (DORA): deployment frequency, lead time for changes, change failure rate, time to restore.

Pipeline stages: **lint > unit test > build image > scan > integration test > deploy staging > smoke test > deploy prod**.