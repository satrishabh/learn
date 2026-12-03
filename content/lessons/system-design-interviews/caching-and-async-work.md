**Baseline:** a 45 to 60 minute system design round; Redis, Amazon SQS, Apache Kafka 4.4 and Stripe (API v1) behaviour as documented in December 2026. **Prerequisites:** steps 1 to 5.

"Add a cache" and "put it on a queue" are the two most common moves in a design interview, and the two most
often made without thought. A strong candidate says what the cache costs (stale data, invalidation, a new
failure mode) and what the queue costs (duplicates, ordering, delay), and shows how the design copes.

## What interviewers look for

- A cache justified by an **access pattern**: a hot read, a high read:write ratio, an expensive computation.
- A clear **invalidation** story: who updates or deletes the cached value, and how stale it may be.
- Async work that is **safe to repeat**, because almost every queue delivers some messages more than once.
- No lost work between "saved to the database" and "sent to the queue".

## Caching patterns

| Pattern | How it works | Watch out for |
|---|---|---|
| Cache-aside (lazy loading) | The app reads the cache; on a miss it reads the database and stores the result with a TTL. On a write it updates the database, then **deletes** the cache key | Cold-start misses; a race can put an old value back (see below) |
| Read-through | Like cache-aside, but the cache library or service loads from the database itself | Same staleness questions, hidden inside the library |
| Write-through | Each write goes to the cache and the database synchronously | Slower writes; caches data that may never be read |
| Write-behind (write-back) | Writes go to the cache and are flushed to the database later | Data loss if the cache fails before the flush. Rarely the right interview answer for important data |

Cache-aside is the default answer. Delete on write rather than update: two concurrent writers that each **set**
the cache can leave it holding the older value, while a delete only forces the next read to reload.

**Invalidation and TTLs.** Even with deletes on write, a race remains: a reader misses, reads the old row, a
writer updates the row and deletes the key, then the reader stores the old value. A **TTL** bounds how long such
an error lives. Choose it from the requirement: "prices may be 60 seconds stale" is a TTL; "a user must see their
own change" is not, so read their own data from the database or bypass the cache after a write. Add random
**jitter** to TTLs so keys written together don't expire together.

**Eviction.** A cache has a memory limit. Name a policy (least recently used, least frequently used) and know
what happens when it's full. In Redis, the `maxmemory-policy` setting decides; with `noeviction`, writes fail
with an error instead of evicting.

**Stampedes.** When a hot key expires, thousands of requests miss at once and all hit the database. Mitigations:
- **request coalescing** ("single flight"): one request per key per server reloads; the others wait for it;
- a short **lock or lease** in the cache, so only one caller in the fleet reloads (Facebook's memcache paper
  describes leases for exactly this);
- **refresh ahead**: reload a hot key shortly before it expires, or serve the stale value while one caller
  refreshes;
- TTL jitter, as above.

## Queues and delivery guarantees

Use a queue when work need not finish inside the request: sending email, resizing images, updating search
indexes. It absorbs bursts, lets you retry, and isolates a slow dependency.

| Guarantee | Meaning | How you get it |
|---|---|---|
| At most once | Never duplicated, may be lost | Acknowledge before processing |
| At least once | Never lost, may be duplicated | Acknowledge after processing; retry on failure |
| Exactly once | Each message has its effect once | Usually at-least-once delivery **plus** idempotent processing |

At-least-once is what most systems give you. Amazon SQS standard queues deliver at least once, and their
documentation warns that a message can occasionally arrive more than once. Kafka's documentation says it
guarantees at-least-once delivery by default; a consumer that crashes after processing but before saving its
position reprocesses those messages. So design every consumer to tolerate a repeat.

Also plan for messages that keep failing: retry a bounded number of times with exponential backoff and jitter,
then move the message to a **dead-letter queue** and alert. Measure queue depth and the age of the oldest message.

## Idempotency keys

An operation is **idempotent** if doing it twice has the same effect as doing it once. Make a non-idempotent
request (charge a card, create an order) safe to retry with an **idempotency key**:
1. The client generates a unique key (a UUID) per logical operation and sends it with every retry.
2. The server stores the key with a hash of the request and, when done, the response, under a unique constraint.
3. A repeat with the same key and the same request returns the stored response; the same key with a different
   request is an error.
4. Keys expire after a retention window. Stripe, for example, documents that API v1 keys can be pruned once they are
   at least 24 hours old.

Consumers use the same idea: record each processed message id in the same transaction as the effect, and skip
ids already seen.

## The outbox pattern

The **dual-write problem**: you commit an order to the database, then publish `OrderPlaced` to a broker. If the
process dies between the two, the event is lost. Publishing first is no better: the event may announce an order
that was rolled back.

The **transactional outbox** fixes it. Insert the event into an `outbox` table **in the same transaction** as
the business change. A separate relay reads the outbox (by polling, or with change data capture such as
Debezium) and publishes each event, then marks it sent. The relay can crash after publishing and before marking,
so it delivers at least once, and consumers must be idempotent.

## Worked example

**Scenario:** an online shop. Product pages are read 200 times for every price change. Placing an order must
send a confirmation email exactly once from the customer's point of view.

**Product pages: cache-aside.**

```text
GET product 42:
  value = cache.get("product:42")
  if miss:
      value = db.select(product 42)
      cache.set("product:42", value, ttl = 60 s + random(0..10) s)
  return value

Price change for product 42:
  db.update(product 42)          -- the database is the source of truth
  cache.delete("product:42")     -- the next read reloads it
```

What you'd say: "In the worst race a price can be stale for up to one TTL, about a minute, which the product
owner accepted. At checkout we always read the price from the database, so the customer is charged the current price."

For a flash sale on one product, add a lease so only one request reloads the key. In Redis,
`SET lock:product:42 <random-token> NX PX 5000` succeeds for only one caller at a time; the others briefly wait and
re-read the cache. The `PX` expiry frees the lock if that caller dies.

**Orders: idempotency key plus outbox.**

```sql
BEGIN;
INSERT INTO idempotency_keys (key, request_hash, order_id) VALUES ($1, $2, $3);  -- key is unique
INSERT INTO orders (id, customer_id, total) VALUES ($3, $4, $5);
INSERT INTO outbox (id, type, payload) VALUES ($6, 'OrderPlaced', $7);
COMMIT;
```

If the client's first attempt timed out but committed, the retry hits the unique constraint. The server then
looks up the stored `order_id` and returns the same response instead of creating a second order.

The relay publishes `OrderPlaced`. The email consumer skips event ids already in a `processed_events` table;
otherwise it sends the email, then records the id. Sending and recording can't share one transaction, so a
crash between them can still send twice. Narrow that window by passing the event id to the
provider as its own idempotency key, if it supports one, and say the remaining risk out loud.

```text
client --(Idempotency-Key)--> Order API --one transaction--> [orders + outbox]
                                                                   |
                                                     relay (poll or CDC)
                                                                   v
                                                        broker topic "orders"
                                                                   |
                                         email consumer (dedupe by event id) --> email provider
```

## Practise it

**Practice:** A payment service calls a bank, then publishes `PaymentCaptured`. Users report rare double charges
and rare missing receipts. In five minutes, explain both bugs and redesign the flow with an idempotency key, an
outbox and an idempotent consumer. Say which duplicates are still possible and why they are harmless.

## References
- [Amazon Builders' Library: Caching challenges and strategies](https://aws.amazon.com/builders-library/caching-challenges-and-strategies/)
- [Amazon Builders' Library: Making retries safe with idempotent APIs](https://aws.amazon.com/builders-library/making-retries-safe-with-idempotent-APIs/)
- [Amazon Builders' Library: Timeouts, retries and backoff with jitter](https://aws.amazon.com/builders-library/timeouts-retries-and-backoff-with-jitter/)
- [Scaling Memcache at Facebook (NSDI 2013)](https://www.usenix.org/conference/nsdi13/technical-sessions/presentation/nishtala)
- [Redis: key eviction](https://redis.io/docs/latest/develop/reference/eviction/) and [the `SET` command](https://redis.io/docs/latest/commands/set/)
- [Amazon SQS: at-least-once delivery](https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/standard-queues.html)
- [Apache Kafka: message delivery semantics](https://kafka.apache.org/44/design/design/)
- [Debezium: outbox event router](https://debezium.io/documentation/reference/stable/transformations/outbox-event-router.html)
- [Stripe: idempotent requests](https://docs.stripe.com/api/idempotent_requests)
