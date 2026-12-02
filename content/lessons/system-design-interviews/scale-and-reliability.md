**Baseline:** a 45 to 60 minute system design round. **Prerequisites:** steps 1 and 2: the scoped URL
shortener with its API and data model.

## What interviewers check

Once the basic design is on the board, the interviewer asks "What breaks first?" and "What happens when X fails?".
They check that you:

- start **simple** and trace one read and one write end to end;
- find the **bottleneck** from the numbers and the access pattern, not from a list of favourite technologies;
- give every addition a **cost**: staleness, ordering, more moving parts;
- design for **failure**: timeouts, bounded retries, degraded modes and no single point of failure on the core path.

## Start simple, then trace

Draw the smallest design that meets the requirements, then walk one request through it:

```text
client --> load balancer --> link service (3 instances, 3 zones) --> PostgreSQL primary
                                   |                                   + standby in another zone
                                   +--> click events (async) --> analytics store
```

- **Redirect (read):** load balancer, any service instance, `SELECT ... WHERE code = $1` by primary key, then 302.
- **Create (write):** a service instance inserts with a random code, retrying on a unique-key conflict.

Say what each box is for. If you can't, it shouldn't be there yet.

## Find the bottleneck

Use the assumptions from step 1: about 100 reads per write, and the redirect is the hot path.

| Pressure | Likely bottleneck | First response | What it costs |
|---|---|---|---|
| Redirect traffic grows | Database reads | Cache hot codes in memory or a shared cache | Stale entries after a delete; invalidation work |
| Reads still grow | One primary | Read replicas | Replication lag: a brand-new link may 404 on a replica |
| Data outgrows one machine | Storage and writes | Partition by `code` | Cross-partition queries, such as "list my links", get harder |
| Click counting on every redirect | Write load on `links` | Send click events to a queue; count in batches | Counts lag; duplicates must be tolerated |

Pick the **one** that the numbers point to and go deep there. Steps 5 to 7 cover the estimates, caching and queues,
and replication and partitioning in detail.

## Design for failure

For every dependency on the core path, say what happens when it is **slow** and when it is **down**:

- **Timeouts** on every network call. Without one, a slow database ties up every worker thread, and the service
  stops answering even the requests that don't need the database.
- **Retries with limits:** a few attempts, exponential backoff and random jitter, and only for operations that
  are safe to repeat. Unlimited retries turn a brief slowdown into an overload.
- **Degraded modes:** if analytics is down, redirects should still work, so click events are sent asynchronously
  and may be dropped. The requirements said counts may lag, so this is allowed.
- **No single point of failure** on the core path: several instances across zones, and a database standby with
  tested failover.
- **Shed load** when overloaded: reject some requests quickly (`503` with `Retry-After`) rather than serve
  everyone slowly.

## Weak and strong answers

**Question:** "Traffic grows 20 times. What do you do?"

**Weak:** "Add Redis, shard the database with Cassandra, and put Kafka in front. It'll scale infinitely."

**Strong:** "Redirects are 99% of traffic and each is a primary-key lookup, so the database read rate is the first
limit. Link popularity is usually skewed, so a small cache of hot codes should absorb most reads. I'd cache with a
short TTL and delete the entry on link deletion, accepting a few seconds where a deleted link still redirects. If
that isn't enough, read replicas come next. A new link might miss on a lagging replica, so for a miss on a code
younger than a few seconds I'd fall back to the primary. Writes are 1% of traffic, so I wouldn't partition until
storage requires it."

## Traps

- **Adding components without a reason** taken from the requirements or the numbers.
- **"Infinitely scalable."** Every design has a next bottleneck. Name it.
- **Retries without backoff or limits**, which amplify an outage.
- **Making the core path depend on a non-core service**, such as waiting for analytics before redirecting.
- **Ignoring what users see** during a failure: an error page, stale data or a slower response.

## Practise it

**Practice:** For the URL shortener, take the database primary failing during peak traffic. Describe, minute by
minute, what users see for redirects and for link creation, which timeouts and retries apply, and what you would
change so that redirects for popular links keep working. Name one trade-off your change introduces.

## References
- [Timeouts, retries and backoff with jitter (Amazon Builders' Library)](https://aws.amazon.com/builders-library/timeouts-retries-and-backoff-with-jitter/)
- [Addressing cascading failures (Google SRE book)](https://sre.google/sre-book/addressing-cascading-failures/)
- [Handling overload (Google SRE book)](https://sre.google/sre-book/handling-overload/)
