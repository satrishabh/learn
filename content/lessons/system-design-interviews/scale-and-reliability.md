## Scale and stay reliable

Start with a simple architecture: clients, an application service, durable storage, and the critical request flow. Trace one read and one write through it before adding complexity.

Then ask what becomes the bottleneck as traffic or data grows. Possible responses include caching a measured hot read, partitioning a growing dataset, queueing work that need not happen in the request, or adding replicas. Each choice adds costs such as stale data, ordering concerns, or operational burden.

Discuss failure behaviour: timeouts, retries with limits, idempotency, backups, and what users see when a dependency is unavailable. Avoid promising that a design is infinitely scalable.

## Practise it

**Practice:** Add one likely bottleneck and one failure mode to your URL-shortener design. Explain a mitigation and its trade-off.