## Explain a delivery pipeline

Describe a pipeline as a sequence of checks that increases confidence in a change: lint and unit tests, build an immutable artifact, scan it, run integration checks, deploy to a representative environment, and verify behavior before promotion.

Explain how the artifact is identified across environments so production runs the same build that passed tests. Discuss approvals or policy checks for high-impact changes, secrets handling through a managed store or short-lived identity, and a rollback path.

A pipeline is not safe just because it is automated. Say what stops promotion, how failures are observed, and how to recover without losing evidence.

## Practise it

**Practice:** Draw a pipeline for a small web service and mark where tests, artifact creation, deployment, and smoke checks happen.