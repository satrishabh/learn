**Baseline:** Redis 8 (the commands here work on Redis 7 too), redis-py 8.2, Python 3.11 or later. The
example runs against fakeredis 2.41, an in-memory emulator, so it needs no server.
**Prerequisites:** Basic Python, and what a key-value store is.

## What you will learn
You will choose the right Redis data type for counters, objects, queues, tags, leaderboards and event logs,
name keys sensibly, and avoid the commands that make a busy Redis stall.

## Redis in one paragraph
Redis keeps all its data in memory and serves it over the network. It runs each command to completion, one at a
time, so every single command is **atomic**: two clients calling `INCR` on the same key at once never lose an
update. That makes Redis fast and simple to reason about, with one catch: a slow command blocks every other
client while it runs. Each key holds one value of one type, and any key can have a **TTL** (time to live),
after which Redis deletes it.

To run a server locally: `docker run -d -p 6379:6379 redis:8.12`, then `redis-cli`.

## The core types
| Type | Example commands | Use it for |
|---|---|---|
| String | `SET k v EX 300`, `GET`, `INCR` | Cached JSON, counters, flags. A string holds text or bytes, up to 512 MB |
| Hash | `HSET user:7 name Asha`, `HGET`, `HINCRBY` | One object, read or changed field by field |
| List | `LPUSH`, `RPOP`, `BRPOP`, `LRANGE` | Simple queues, recent-items lists (trim with `LTRIM`) |
| Set | `SADD`, `SISMEMBER`, `SINTER` | Unique members: tags, "who has seen this" |
| Sorted set | `ZADD`, `ZINCRBY`, `ZRANGE ... REV WITHSCORES` | Leaderboards, timelines, anything ordered by a score |
| Stream | `XADD`, `XREADGROUP`, `XACK` | An append-only event log with consumer groups |

Redis 8 also includes JSON documents, a search and query engine, and vector sets for similarity search.

Pick the type by how you **read** the data. To show the top ten learners, a sorted set returns them already
ordered. Storing scores as JSON strings would mean loading and sorting them all in your code.

**List or stream?** A list pop removes the item, so a worker that crashes after popping loses it. A stream keeps
entries. Consumers in a group acknowledge each one with `XACK`, and unacknowledged entries can be claimed by
another consumer.

## Keys and the commands to avoid
- Name keys `type:id[:part]`, such as `user:7`, `views:lesson:138` or `leaderboard:week`. Namespaces keep keys
  readable and help when you need to find them.
- Give every cache key a TTL. Without one, it stays until memory runs out or someone deletes it.
- **Never run `KEYS *` in production.** It scans every key in one blocking command. Use `SCAN`, which walks the
  keyspace in small batches. In the same way, prefer `HSCAN`, `SSCAN` and `ZSCAN` over reading a huge
  collection in one go.
- Keep values small. A 50 MB value takes time to send, and blocks other clients while Redis handles it.
- `ZREVRANGE` is deprecated since Redis 6.2. Use `ZRANGE key 0 9 REV WITHSCORES` instead.

## Worked example
Run `pip install redis fakeredis`, and save as `structures.py`:

```python
import fakeredis  # an in-memory Redis emulator; with a server, use redis.Redis(decode_responses=True)

r = fakeredis.FakeRedis(decode_responses=True)

# String: a cached value with a TTL, and an atomic counter
r.set("lesson:138", '{"title": "Redis data structures"}', ex=300)
print("ttl:", r.ttl("lesson:138"))
print("views:", r.incr("views:lesson:138"), r.incr("views:lesson:138"))

# Hash: one object, read and updated field by field
r.hset("user:7", mapping={"name": "Asha", "plan": "pro"})
r.hincrby("user:7", "streak", 1)
print("user:", r.hgetall("user:7"))

# List: a work queue (push on the left, pop from the right: first in, first out)
r.lpush("jobs:email", "welcome:7")
r.lpush("jobs:email", "reminder:9")
print("next job:", r.rpop("jobs:email"), "| waiting:", r.llen("jobs:email"))

# Set: unique members, and set algebra
print("added:", r.sadd("tags:lesson:138", "redis", "caching", "redis"))
r.sadd("tags:lesson:139", "redis", "patterns")
print("shared tags:", r.sinter("tags:lesson:138", "tags:lesson:139"))

# Sorted set: a leaderboard kept in score order
r.zadd("leaderboard:week", {"asha": 120, "ravi": 95, "mei": 140})
print("ravi now:", r.zincrby("leaderboard:week", 30, "ravi"))
print("top 2:", r.zrange("leaderboard:week", 0, 1, desc=True, withscores=True))

# Stream: an append-only log that consumers read at their own pace
r.xadd("events:lessons", {"type": "LessonCompleted", "user": "7", "lesson": "138"})
r.xadd("events:lessons", {"type": "LessonCompleted", "user": "9", "lesson": "139"})
print("events:", r.xlen("events:lessons"))

print("type of user:7 ->", r.type("user:7"))
```

Run `python structures.py`. Expected output:

```text
ttl: 300
views: 1 2
user: {'name': 'Asha', 'plan': 'pro', 'streak': '1'}
next job: welcome:7 | waiting: 1
added: 2
shared tags: {'redis'}
ravi now: 125.0
top 2: [('mei', 140.0), ('ravi', 125.0)]
events: 2
type of user:7 -> hash
```

These replies are Redis's documented behaviour: `INCR` returns the new value, `SADD` returns how many members
were *new* (the second `redis` was ignored), and `ZINCRBY` returns the new score. Hash values come back as
strings, because Redis stores them as strings.

## Practice and self-review
- Add `r.hset("user:7", "plan", "free")`. What does it return, and why is that different from the first `HSET`?
- Replace the list queue with a stream and a consumer group. What happens to an entry a consumer read but never
  acknowledged?
- Store each learner's weekly points so you can show the top ten and any learner's rank. Which type and
  commands would you use?
- A colleague runs `KEYS session:*` on production to count sessions. Explain the risk and suggest a safer way.

## References
- [Redis data types](https://redis.io/docs/latest/develop/data-types/)
- [Redis command reference](https://redis.io/docs/latest/commands/)
- [redis-py documentation](https://redis.readthedocs.io/en/stable/)
- [fakeredis documentation](https://fakeredis.readthedocs.io/en/latest/)
