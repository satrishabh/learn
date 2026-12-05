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

## Interview questions

These numbers were computed, or simulated, in Python 3.15.2. They rest on the stated assumptions, such as
independent failures, so say the assumptions aloud when you use them.

**Q: The load balancer is 99.99% available, and the service and database are 99.95% each. What does a user get?**
Less than the weakest part, because a request needs all three: 0.9999 × 0.9995 × 0.9995 = 99.89%, about 578 minutes
of downtime a year, against 53 minutes for the load balancer alone and 263 for each of the others. Every
dependency added to the core path multiplies in another factor below 1. That's the arithmetic behind keeping
analytics off the redirect path.

**Q: Each service instance is only 99.5% available. How do three of them do?**
If they fail independently, the service is down only when all three are: 1 − 0.005³ = 99.9999875%, about 4 seconds
a year. "Independently" is the catch: three instances in one zone, on one bad deploy or behind one shared
dependency fail together, and then three are no better than one. That's why the design spreads instances across
zones and rolls deploys out gradually.

**Q: Three layers each try a failing call 3 times. How many calls reach the database?**
3 × 3 × 3 = 27 for one user request, and 81 with a fourth layer, arriving exactly when the database is already
struggling. Retry at one layer only (usually the one closest to the user, or the one that knows the operation is
safe to repeat), cap attempts, add backoff with jitter, and consider a retry budget, such as "retries may add at
most 10% to traffic".

**Q: The database is at 50% utilisation and responds in 20 ms. What happens at 90%?**
Latency doesn't grow in proportion to load; it climbs steeply near capacity. In a simple single-server queue
(M/M/1) with a 10 ms average service time, the formula 10 ms ÷ (1 − utilisation) gives 20 ms at 50%, 50 ms at
80%, 100 ms at 90% and 200 ms at 95%. A simulation of 400,000 requests gave 20, 50, 101 and 218 ms: close to the
formula, and noisier near capacity, where queues swing the most. Plan to run well below capacity, and shed load
before you reach it.

**Q: How much of the read traffic will a cache of the top 1% of links absorb?**
It depends on how skewed popularity is, so state a model. With 1,000,000 links and Zipf-distributed popularity
(exponent 1), the top 10,000 links served 68.0% of reads (68.1% in a 200,000-request sample), and the top 100,000
served 84.0%. With a steeper exponent of 1.2, the top 10,000 served 91.0%. Measure the real distribution from logs
before sizing the cache.

**Q: Why does a missing timeout take the whole service down?**
Little's law: busy workers = requests per second × time each request holds a worker. At 1,000 requests a second and
50 ms each, 50 workers are busy. If the database starts taking 2 seconds and there's no timeout, 2,000 workers are
needed, so a pool of 200 is exhausted and even requests that don't touch the database wait. A 100 ms timeout caps
it at 100 busy workers: those requests fail fast, and everything else keeps working.

## Practise it

**Practice:** For the URL shortener, take the database primary failing during peak traffic. Describe, minute by
minute, what users see for redirects and for link creation, which timeouts and retries apply, and what you would
change so that redirects for popular links keep working. Name one trade-off your change introduces.

## References
- [Timeouts, retries and backoff with jitter (Amazon Builders' Library)](https://aws.amazon.com/builders-library/timeouts-retries-and-backoff-with-jitter/)
- [Addressing cascading failures (Google SRE book)](https://sre.google/sre-book/addressing-cascading-failures/)
- [Handling overload (Google SRE book)](https://sre.google/sre-book/handling-overload/)
