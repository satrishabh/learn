**Baseline:** a 45 to 60 minute system design round; PostgreSQL 19, Amazon DynamoDB, MongoDB 9.0 and Apache Cassandra behaviour as documented in December 2026. **Prerequisites:** steps 1 to 6.

Most deep dives end up at the data layer: "What happens when this table doesn't fit on one machine?" or "The
user just posted, but the post isn't there. Why?" This lesson covers replication, partitioning, choosing a store
and the CAP theorem, stated precisely enough to survive follow-up questions.

## What interviewers look for

- You scale **reads** with replicas and caches, and **writes or data size** with partitioning, and you know the
  difference.
- You can name the anomaly a design allows (stale reads, lost writes on failover) and say when it matters.
- Your partition key comes from the **access patterns**, and you can name its hot spots.
- You choose a store for its data model and queries, not its popularity.

## Replication

**Single leader (leader/follower).** All writes go to the leader, which streams its log to followers. Followers
serve reads. It's the default shape of PostgreSQL, MySQL and MongoDB replica sets.
- **Synchronous** replication waits for a follower before confirming a commit: no committed data is lost if the
  leader dies, but writes are slower, and they stall if the synchronous follower is down.
- **Asynchronous** replication confirms first: fast, but a failover can lose the last few commits. PostgreSQL
  streaming replication is asynchronous by default; synchronous replication is a setting.

**Replication lag** causes anomalies you should name:
- **Read-your-writes** breaks when a user writes to the leader and then reads from a lagging follower. Fixes:
  read the user's own data from the leader for a short time after they write, or remember the log position of
  their write and read only from a follower that has replayed past it.
- **Monotonic reads** break when successive reads hit different followers and time seems to go backwards. Fix:
  pin each user's session to one follower.

**Multi-leader and leaderless.** Several nodes accept writes, so concurrent writes can conflict and need a
resolution rule (last-write-wins, merging, or application logic). Dynamo-style leaderless stores write to W of
N replicas and read from R. Choosing W + R > N makes every read set overlap every write set, so a read usually
sees the latest acknowledged write, but overlap alone doesn't make the system linearizable. Cassandra lets each
request choose its consistency level (for example `ONE` or `QUORUM`).

## Partitioning (sharding)

Split the data so each node owns a part.

| Strategy | Good for | Risk |
|---|---|---|
| By key range (A to F, G to M…) | Range scans in key order | Hot spots when keys are sequential, such as timestamps: all new writes hit the last range |
| By hash of the key | Spreading load evenly | Range scans by key become scatter-gather across every shard |

**Choose the key from the most frequent query.** Ideally one request touches one shard. Then ask:
- **Hot keys.** One celebrity, one huge tenant or one viral product can overload a single shard. Options: cache
  hot reads; split a hot key by adding a suffix (`product42#0` to `product42#9`) and merge on read.
- **Secondary indexes.** A local index per shard makes a query by another field ask every shard. A global index
  is partitioned separately, so a write updates several partitions, often asynchronously (DynamoDB global
  secondary indexes, for example, only support eventually consistent reads).
- **Resharding.** Moving data is slow and risky. Pick a key that lets you add shards without moving most data.

**Consistent hashing.** With `shard = hash(key) mod N`, adding a node moves most keys: going from 4 to 5 nodes
keeps a key in place only when `hash mod 4` equals `hash mod 5`, which is true for 4 residues out of 20, so about
80% of keys move. Consistent hashing places nodes and keys on a ring; each key belongs to the next node
clockwise. Adding a fifth node moves only the keys it takes over: about one fifth. With one position per node,
shares are uneven, so each node gets many **virtual nodes**. In a 200,000-key simulation, one position per node
gave shares from about 1% to 40%; 100 virtual nodes per node gave 18% to 23%, and about 20% of keys moved when
the fifth node joined. Dynamo and Cassandra both use this idea.

## Choosing a store

| Store type | Examples | Fits | Gives up |
|---|---|---|---|
| Relational | PostgreSQL, MySQL | Transactions across rows, constraints, joins, ad hoc queries | Horizontal write scaling needs sharding you mostly build yourself |
| Key-value | Redis, DynamoDB | Get and put by key with predictable latency | Queries other than by key (DynamoDB adds sort keys and indexes) |
| Document | MongoDB | Self-contained records with nested data, read and written as a unit | Cross-document joins and constraints are weaker |
| Wide-column | Cassandra, Bigtable, HBase | Very high write rates; rows sorted within a partition (time series, messages) | You design one table per query; no joins |

Say the access patterns first, then the store. "Orders need transactions and flexible reporting, so PostgreSQL"
beats "NoSQL scales better".

## CAP and PACELC, precisely

- **CAP** (Brewer's conjecture, proved by Gilbert and Lynch): when a network **partition** separates nodes, a
  system can't be both **consistent** in the sense of *linearizable* (every read sees the latest write, as if
  there were one copy) and **available** (every request to a non-failing node gets a non-error response). It is
  not "pick two of three": partitions happen, so the choice is what to do during one.
- The C in CAP isn't the C in ACID. ACID consistency means transactions keep the database's invariants.
- **PACELC** (Abadi) adds the normal case: if **P**artitioned, choose **A** or **C**; **E**lse, choose
  **L**atency or **C**onsistency. Waiting for replicas costs latency even when nothing is broken.
- Many products are configurable, so describe the setting, not the brand. DynamoDB reads are eventually
  consistent by default, with strongly consistent reads available for tables. MongoDB sends reads to the
  primary by default.

## Traps

- "We'll shard" with no key, or sharding a dataset that fits on one machine.
- Read replicas for a write bottleneck. Replicas copy every write; they don't reduce it.
- "Cassandra is AP, so it's eventually consistent." It depends on the consistency level each request uses.
- Ignoring failover: who promotes a follower, and what happens to writes the old leader confirmed?

## Worked example

**Scenario:** an online shop's orders. Two million orders a day at about 2 KB per order including indexes.
Customers check their order history; merchants see their own orders; support looks orders up by id.

1. **Size it.** 2,000,000 × 2 KB = 4 GB a day, about 1.5 TB a year and about 4.4 TB over three years. Writes
   average 2,000,000 / 86,400 ≈ 23 per second, so about 230 per second at a 10× sale peak. "That's comfortable
   for one PostgreSQL primary. I won't shard yet."
2. **Replicate.** One primary and two asynchronous followers in other zones serve history and merchant reads.
   "If we fail over, we can lose the last moments of commits. For orders I'd make one follower synchronous and
   accept slower commits, or rely on the payment record to reconcile."
3. **Read-your-writes.** After checkout the customer opens the order page. "For a few seconds after a write I
   read that customer's orders from the primary, or I read from a follower only once it has replayed past the
   write's log position."
4. **When we must shard.** Hash-partition by `customer_id`: order history, the most frequent query, stays on one
   shard. Encode the shard in the order id so a lookup by id goes straight to it. The merchant view becomes a
   separate read model partitioned by `merchant_id`, fed asynchronously from the orders (through an outbox or
   change data capture), so it may lag by seconds.
5. **Hot spot.** One merchant has 30% of all orders. "In the merchant read model I give large merchants a bucket
   suffix: the key is `(merchant_id, bucket)` with `bucket = hash(order_id) mod 8`. That merchant's writes spread
   over eight partitions, and its dashboard reads the eight and merges them. Small merchants keep one bucket."

```text
           writes                 async replication
client ---> order API ---> [primary] ------------> [follower A] [follower B]
              |                |                           ^
              |                +-- outbox / CDC --> merchant read model (by merchant_id, bucket)
              +-- history reads (own recent writes: primary; otherwise followers)
```

## Practise it

**Practice:** You run a chat service where messages are read by conversation, newest first. Choose a store and a
partition key, name the hot spot (a 50,000-member group), and explain how a user who just sent a message sees it
straight away even if reads go to replicas.

## References
- [PostgreSQL: high availability and streaming replication](https://www.postgresql.org/docs/current/warm-standby.html)
- [PostgreSQL: replication settings](https://www.postgresql.org/docs/current/runtime-config-replication.html)
- [Dynamo: Amazon's highly available key-value store (SOSP 2007)](https://www.allthingsdistributed.com/files/amazon-dynamo-sosp2007.pdf)
- [Apache Cassandra: Dynamo-style architecture and tunable consistency](https://cassandra.apache.org/doc/latest/cassandra/architecture/dynamo.html)
- [DynamoDB: read consistency](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/HowItWorks.ReadConsistency.html)
- [DynamoDB: designing partition keys](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/bp-partition-key-design.html)
- [MongoDB: read preference](https://www.mongodb.com/docs/manual/core/read-preference/)
- [Brewer: CAP twelve years later](https://www.infoq.com/articles/cap-twelve-years-later-how-the-rules-have-changed/)
- [Abadi: Consistency tradeoffs in modern distributed database system design (PACELC)](https://www.cs.umd.edu/~abadi/papers/abadi-pacelc.pdf)
- [Jepsen: linearizability](https://jepsen.io/consistency/models/linearizable)
