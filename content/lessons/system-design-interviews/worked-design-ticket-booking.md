**Baseline:** a 45 to 60 minute system design round; the SQL assumes PostgreSQL 19 at its default Read Committed isolation level. **Prerequisites:** steps 1 to 7.

This lesson runs one design from start to finish, in the order you'd use in a 45-minute interview: requirements,
estimates, API, data model, high-level design, deep dives, bottlenecks and trade-offs. Each step ends with what
you'd say out loud. The problem: **design a ticket booking system for concerts**, where fans pick seats.

## A 45-minute plan

| Minutes | Step |
|---|---|
| 0 to 5 | Requirements and what's out of scope |
| 5 to 10 | Estimates that change a decision |
| 10 to 15 | API and data model |
| 15 to 25 | High-level design and one read and one write traced through it |
| 25 to 40 | Deep dives: double booking, holds, payment, the on-sale rush |
| 40 to 45 | Bottlenecks, failures, trade-offs and what you'd do next |

## 1. Requirements

**Functional:** browse events; see a seat map with availability; hold chosen seats for a few minutes; pay;
receive tickets. **Out of scope** (say it): resale, dynamic pricing, recommendations, venue set-up tools.

**Non-functional:**
- **No double booking.** A seat is sold at most once. This needs strong consistency per seat.
- **Survive the on-sale rush** for a popular event without falling over or being unfair.
- Seat maps may be a second or two stale; the hold step is where truth is checked.
- Booking is worth more than availability: during a database failure, refuse bookings rather than oversell.

*What you'd say:* "Correctness of the sale is the one thing I won't trade. Everything else, I'll trade for
speed and cost."

## 2. Estimates

Assumptions: 10 million event-page and seat-map views on a normal day; 100,000 events a year averaging 5,000
seats; a big on-sale has 50,000 seats, 2.5 tickets per order and 1 million fans arriving at once.

```text
Normal day:   10,000,000 / 86,400 ≈ 116 views per second. Small.
Big on-sale:  50,000 seats / 2.5 per order = 20,000 orders
Seat rows:    100,000 events × 5,000 seats × 200 bytes ≈ 100 GB per year. Small.

Without a waiting room: 1,000,000 fans refreshing every 5 s = 200,000 requests per second,
                        all fighting over the same few thousand best seats.
With a waiting room admitting 2,000 fans per minute (≈ 33 per second):
  each admitted fan, over about 5 minutes, loads the seat map 10 times and tries 2 holds
  seat-map loads ≈ 33 × 10 ≈ 333 per second
  hold attempts  ≈ 33 × 2  ≈ 67 per second
  fans in the booking flow at once (Little's law) ≈ 33 per second × 300 s = 10,000
  if half of them buy: 20,000 orders / (33 × 0.5 per second) ≈ 1,200 s = 20 minutes to sell out
Waiting-room status polls: 1,000,000 fans every 15 s ≈ 67,000 requests per second.
```

*What you'd say:* "The data is small and the steady load is small. The hard parts are one rush and contention on
the same rows. A waiting room turns 200,000 chaotic requests per second into a few hundred controlled ones, and
its own status checks must be cheap enough to serve tens of thousands per second."

## 3. API

```text
GET  /events/{eventId}                          event details (cacheable)
GET  /events/{eventId}/seats                    availability for the seat map (cached 1 to 2 s)
POST /events/{eventId}/holds                    body: { seatIds: [...] }, header: Idempotency-Key
     -> 201 { holdId, expiresAt }  |  409 { unavailableSeatIds }
POST /holds/{holdId}/checkout                   starts payment; returns the payment session
POST /payments/webhook                          the payment provider confirms or fails a payment
GET  /orders/{orderId}                          order and tickets
```

*What you'd say:* "Creating a hold is the only contended write. It's idempotent, so a retry after a timeout
doesn't create a second hold."

## 4. Data model

PostgreSQL, because the core operation is a transaction over a few rows and correctness matters most.

```text
events (event_id PK, venue_id, starts_at, on_sale_at, status)
seats  (event_id, seat_id, section, row_label, seat_number, price_band,
        status: AVAILABLE | HELD | SOLD, hold_id, hold_expires_at, order_id,
        PRIMARY KEY (event_id, seat_id))
holds  (hold_id PK, event_id, user_id, expires_at, status, idempotency_key UNIQUE)
orders (order_id PK, hold_id UNIQUE, user_id, total, status: PENDING | PAID | REFUNDED)
payments (payment_id PK, order_id, provider_ref UNIQUE, status)
```

## 5. High-level design

```text
fans --> CDN (venue layout, event pages, static assets)
  |
  +--> waiting room (admission tokens; cheap status checks)
  |
  +--> API gateway (auth, rate limits, admission token check)
          |
          +--> catalogue service --> read replicas + cache
          +--> seat-map service --> cache (availability per event, 1 to 2 s TTL) --> replica
          +--> booking service  --> PostgreSQL primary (seats, holds, orders) --> outbox
          |                                                                   |
          +--> payment service <--> payment provider (webhooks)              broker --> ticket and email workers
```

Trace a write: an admitted fan posts a hold, the booking service updates the seat rows on the primary in one
transaction, and returns the hold. Trace a read: the seat map comes from the cache, refreshed from a replica
every second or two.

## 6. Deep dives

**No double booking.** Take seats with one conditional update inside a transaction:

```sql
UPDATE seats
SET status = 'HELD', hold_id = $1, hold_expires_at = now() + interval '10 minutes'
WHERE event_id = $2
  AND seat_id = ANY($3)
  AND (status = 'AVAILABLE' OR (status = 'HELD' AND hold_expires_at < now()));
```

If the number of rows updated is less than the number of seats asked for, roll back and return 409. Under
PostgreSQL's default Read Committed level, a second transaction updating the same row waits for the first to finish.
If the first commits, the second re-evaluates the `WHERE` clause against the new version of the row. The seat is now
`HELD`, so the second update skips it. Two holds can't both win. Two holds over overlapping seats can deadlock;
PostgreSQL detects that and aborts one, which you return as 409. Locking seats in a consistent order (for example
`SELECT … ORDER BY seat_id FOR UPDATE` first) avoids most deadlocks.

**Hold expiry.** Expired holds count as available in the `WHERE` clause above, so expiry needs no timer to be
correct. A background job tidies expired holds so the seat map stays accurate.

**Payment.** At checkout, extend the hold to cover the payment session, and make the payment session expire
first. Create the payment with the hold id as the provider's idempotency key. When the webhook says "paid",
confirm only if the hold is still yours:

```sql
UPDATE seats SET status = 'SOLD', order_id = $1 WHERE hold_id = $2 AND status = 'HELD';
```

If that updates fewer rows than the order has seats, refund automatically and tell the fan. Webhooks can arrive
more than once, so record the provider's event id and ignore repeats. Issue tickets and emails from an outbox
event, with idempotent consumers.

**The on-sale rush.** The waiting room issues signed admission tokens at a fixed rate; the gateway rejects
booking calls without one. Admitting in arrival order (or by lottery) is a fairness decision for the business.
Serve the seat map as a static layout from the CDN plus an availability **bitmap**: 50,000 seats ÷ 8 = 6,250
bytes, against about 1.5 MB for 30 bytes of JSON per seat. Rate-limit holds per user and per payment card to
slow bots.

**General admission** (no seat choice) is a counter instead: `UPDATE ticket_types SET available = available - $n
WHERE id = $1 AND available >= $n`. One row is now very hot; split the stock into several rows and take from any
row with stock if it becomes a bottleneck.

## 7. Bottlenecks, failures and trade-offs

| Risk | Mitigation | Cost |
|---|---|---|
| One event's rows are hot | One primary handles about 67 holds per second; partition by `event_id` if total load grows | Cross-event queries become scatter-gather |
| Primary fails during an on-sale | Synchronous standby, quick promotion; the booking API fails closed | Slower commits; minutes without sales |
| Payment provider slow or down | Timeouts, holds extended once, clear message to fans | Seats locked up longer |
| Stale seat map | Holds re-check on the primary; 409 lists what's gone | Some fans see a seat then lose it |
| Bots | Admission tokens, per-user limits, verification for suspicious traffic | Friction for real fans |

*What you'd say to close:* "I chose consistency over availability for the hold and sale, and gave up freshness on
the seat map to protect the primary. With more time I'd look at fraud, at multi-region failover, and at
measuring how long fans wait."

## Interview questions

The SQL below was run step by step on PostgreSQL 19.0 through PGlite 0.6.1, which has a single connection, so it
checks each statement's logic, not two transactions racing; for the race, rely on the Read Committed rules
described in step 6. The arithmetic was redone in Python 3.15.2.

**Q: Do the estimates in step 2 hold up?**
Yes: 10,000,000 views / 86,400 s is 115.7 per second; 2,000 admissions a minute is 33.3 per second, giving 333
seat-map loads and 67 holds per second; 33.3 × 300 s is 10,000 fans in the flow; 20,000 orders at 16.7 a second
take 20 minutes; and 1,000,000 fans polling every 15 s is 66,667 requests a second. Redoing your own numbers
aloud before you rely on them is part of the answer.

**Q: Fan A holds seats 1 and 2. Fan B asks for seats 2 and 3. What happens?**
B's conditional `UPDATE` reported 1 row updated (seat 3) for 2 seats requested. The service compares the count with
the request, rolls the transaction back, and returns 409 with seat 2 as unavailable, so B never holds a partial
set. Checking the row count is the whole mechanism; ignoring it is the bug.

**Q: A's hold expires before any cleanup job runs. Can fan C take those seats?**
Yes. After A's `hold_expires_at` passed, C's hold on seats 1 and 2 updated both rows, because the `WHERE` clause
treats an expired `HELD` seat as available. The background job only tidies the seat map; correctness doesn't
depend on it running on time.

**Q: A's payment webhook arrives after C took the seats. What does the confirm step do?**
`UPDATE seats SET status = 'SOLD' ... WHERE hold_id = 'A' AND status = 'HELD'` updated 0 rows, because the seats
now carry C's hold id; C's confirmation updated 2 and the seats became `SOLD` with C's order. Zero rows for A
means A paid for seats they no longer hold, so the service refunds A automatically. That's why the hold should
outlive the payment session.

**Q: How does the general-admission counter stop overselling?**
The condition is inside the update: `available = available - $n WHERE id = $1 AND available >= $n`. With 3 tickets
left, a request for 2 succeeded and left 1, a second request for 2 updated 0 rows, and a request for 1 left 0.
Reading the count first and writing it back later is the race that oversells; one conditional statement avoids it.

**Q: Is a bitmap really much smaller than JSON for a 50,000-seat map?**
Measured with half the seats free at random: compact JSON with an id and a flag per seat was 1,311,976 bytes (26
bytes a seat, close to the lesson's 30), or 134,777 gzipped. The bitmap was 6,250 bytes, and 6,273 gzipped,
because random bits don't compress. Even after gzip, the bitmap is about 21 times smaller, which matters when
thousands of fans reload the map every few seconds.

## Practise it

**Practice:** Run this design aloud in 45 minutes using the plan above, but for a restaurant table booking
service where each table has 15-minute slots. Change the estimates, the data model and the double-booking query,
and say which deep dive matters most now.

## References
- [PostgreSQL: transaction isolation (Read Committed)](https://www.postgresql.org/docs/current/transaction-iso.html)
- [PostgreSQL: explicit locking and deadlocks](https://www.postgresql.org/docs/current/explicit-locking.html)
- [Stripe: idempotent requests](https://docs.stripe.com/api/idempotent_requests)
- [Stripe: webhooks, including duplicate events](https://docs.stripe.com/webhooks)
- [Amazon Builders' Library: Using load shedding to avoid overload](https://aws.amazon.com/builders-library/using-load-shedding-to-avoid-overload/)
- [Amazon Builders' Library: Making retries safe with idempotent APIs](https://aws.amazon.com/builders-library/making-retries-safe-with-idempotent-APIs/)
