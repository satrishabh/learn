## Designing for failure

Assume every network call can fail or hang.

- **Timeouts** on every call (never infinite)
- **Retries** with exponential backoff and jitter, only for idempotent operations
- **Circuit breakers** stop hammering a failing dependency
- **Bulkheads** isolate resource pools so one slow dependency cannot exhaust all threads
- **Fallbacks** degrade gracefully (cached data, default response)
- **Rate limiting** protects services from overload

## Libraries and chaos testing

Implementations: Resilience4j (Java), cockatiel / opossum (Node), `failsafe-go` (Go), or a **service mesh** (Istio, Linkerd) that adds retries, mTLS and traffic splitting without code changes.

Verify it all with chaos experiments: kill pods and inject latency in staging.