**Baseline:** Redis 8 (the commands here work on Redis 7 too), redis-py 8.2, Python 3.11 or later. The
example runs against fakeredis 2.41, an in-memory emulator.
**Prerequisites:** *Redis data structures*.

## What you will learn
You will put a Redis cache in front of a slow database with the cache-aside pattern, keep it correct when the
data changes, and stop a popular key's expiry from flooding the database.

## Cache-aside, and its alternatives
In **cache-aside** (also called lazy loading) the application does the work:

1. Read the key from Redis. On a **hit**, return it.
2. On a **miss**, load from the database, store the result with a TTL, and return it.
3. On a **write**, update the database, then **delete** the key. The next read reloads it.

Delete rather than update the cached copy. Two writers racing to *update* the cache can leave the older value
there; a deleted key can only be refilled from the database. Delete **after** the database commit. Delete
first, and a reader can refill the cache with the old row before your commit lands.

Other patterns:
- **Write-through:** every write goes to the cache and the database together. Reads always hit, but you cache
  data nobody reads.
- **Write-behind:** writes go to the cache, and the database is updated later. Writes are fast, but a crash can
  lose them. Avoid it for data you can't lose.
- **Refresh-ahead:** refresh popular keys shortly before they expire, so readers never see the miss.

The rule behind all of them: Redis is a **copy**. The database is the source of truth, and the application must
work, more slowly, when Redis is empty or down.

## TTLs, invalidation and versioned keys
- A **TTL** is the safety net that limits how long a missed invalidation can serve stale data. Choose it per
  data type: minutes for a topic page, seconds for a stock count.
- Add **jitter**: `600 + random(0..60)` seconds. Keys written together otherwise expire together, and the misses
  arrive together.
- Put a **version in the key** (`topic:v1:redis`). When the cached format changes, bump it to `v2`. Old entries
  are simply never read again, and expire on their own.
- **Cache "not found" briefly.** Otherwise every request for a missing ID reaches the database, which is an easy
  way to overload it.

## Stampedes and hot keys
When a popular key expires, every request in that moment misses and runs the same expensive query: a
**cache stampede**. Defences:
- **Single flight:** the first caller to miss takes a short lock (`SET lock:key 1 NX PX 5000`) and rebuilds the
  entry. The others wait briefly and read the new value. Set a lock TTL in case the rebuilder dies.
- **Refresh-ahead or early expiry,** so the key is rebuilt before it expires.

A **hot key**, one key read by everyone, can saturate one Redis node. Keep a very short-lived copy in each
application instance's memory, or spread reads across replicas.

When memory is full, Redis applies `maxmemory-policy`. The default, `noeviction`, rejects writes. For a pure
cache, `allkeys-lru` or `allkeys-lfu` evicts the least recently or least frequently used keys instead.

## Worked example
Run `pip install redis fakeredis`, and save as `cache_aside.py`:

```python
import json
import random
import threading
import time
from concurrent.futures import ThreadPoolExecutor

import fakeredis  # with a server: redis.Redis(decode_responses=True)

r = fakeredis.FakeRedis(decode_responses=True)

# ---- the source of truth: a slow database ----
topics = {"redis": {"slug": "redis", "name": "Redis & Caching"}}
queries = 0
count_lock = threading.Lock()

def load_topic(slug):
    global queries
    with count_lock:
        queries += 1
    time.sleep(0.2)  # a slow query
    return topics.get(slug)

# ---- cache-aside with stampede protection ----
TTL = 600

def get_topic(slug):
    key = f"topic:v1:{slug}"  # the version in the key lets you change the format safely
    cached = r.get(key)
    if cached is not None:
        return json.loads(cached)  # "null" is a cached "not found"
    if r.set(f"lock:{key}", "1", nx=True, px=5000):  # only one caller rebuilds the entry
        try:
            cached = r.get(key)  # someone may have filled it while we waited
            if cached is not None:
                return json.loads(cached)
            topic = load_topic(slug)
            ttl = TTL if topic else 60  # cache misses too, but briefly
            r.set(key, json.dumps(topic), ex=ttl + random.randint(0, 60))  # jitter spreads expiries
            return topic
        finally:
            r.delete(f"lock:{key}")
    for _ in range(40):  # everyone else waits briefly for the rebuild
        time.sleep(0.05)
        cached = r.get(key)
        if cached is not None:
            return json.loads(cached)
    return load_topic(slug)  # the rebuild is too slow: go to the database

def rename_topic(slug, name):
    topics[slug]["name"] = name  # 1. update the source of truth
    r.delete(f"topic:v1:{slug}")  # 2. then delete the cached copy

with ThreadPoolExecutor(max_workers=20) as pool:
    results = list(pool.map(get_topic, ["redis"] * 20))
print(f"20 concurrent reads: queries={queries}, names={sorted({t['name'] for t in results})}")

get_topic("redis")
print(f"one more read:       queries={queries}")

rename_topic("redis", "Redis in practice")
name = get_topic("redis")["name"]
print(f"after the rename:    queries={queries}, name={name!r}")

first, second = get_topic("kafka"), get_topic("kafka")
print(f"unknown topic twice: {first}, {second}, queries={queries}")
print("TTL between 600 and 660:", 600 <= r.ttl("topic:v1:redis") <= 660)
```

Run `python cache_aside.py`. Expected output:

```text
20 concurrent reads: queries=1, names=['Redis & Caching']
one more read:       queries=1
after the rename:    queries=2, name='Redis in practice'
unknown topic twice: None, None, queries=3
TTL between 600 and 660: True
```

Twenty simultaneous misses cost one query, because only the lock holder went to the database. The rename
deleted the key, so the next read fetched the new name. The second lookup of the unknown topic was answered by
the cached `null`.

## Practice and self-review
- Remove the lock and run again. How many queries do the 20 concurrent reads make now?
- In `rename_topic`, swap the two steps. Describe the interleaving of a reader and a writer that leaves the old
  name cached for ten minutes.
- Redis goes down. What does `get_topic` do now, and what should it do? Sketch the change.
- Which TTL would you choose for a topic page, a learner's progress count, and a feature flag? Why?

## References
- [Redis: client-side caching](https://redis.io/docs/latest/develop/clients/client-side-caching/)
- [Redis: key eviction](https://redis.io/docs/latest/develop/reference/eviction/)
- [Redis `SET` command (NX, PX, EX)](https://redis.io/docs/latest/commands/set/)
- [AWS whitepaper: caching patterns](https://docs.aws.amazon.com/whitepapers/latest/database-caching-strategies-using-redis/caching-patterns.html)
