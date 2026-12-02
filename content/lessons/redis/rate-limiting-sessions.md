**Baseline:** Redis 8.4 or later for `DELEX` (everything else works on Redis 7), redis-py 8.2, Python 3.11 or
later. The example runs against fakeredis 2.41, an in-memory emulator, set to behave like Redis 8.4.
**Prerequisites:** *Caching patterns*.

## What you will learn
You will build two rate limiters, keep web sessions in Redis so any app replica can serve any user, and take a
lock that only its owner can release. You will also see what changes when Redis runs in production.

## Rate limiting
A rate limiter answers one question per request: is this client still within its limit? Count by user ID or API
key where you can, and by IP address only as a fallback, because many users can share one address. When the
answer is no, return `429 Too Many Requests` with a `Retry-After` header.

**Fixed window.** One counter per client per window, such as `rl:asha:16` for the 16th minute. `INCR` it and
compare with the limit. Sending `INCR` and `EXPIRE` as two separate calls is a classic bug: if the process stops
between them, the key never expires and the user stays blocked. Run them in one `MULTI`/`EXEC` transaction, as
the example does, or in a Lua script. `EXPIRE ... NX` (Redis 7+) sets the expiry only once, so the window doesn't
keep sliding. The weakness: a client can send a full quota at the end of one window and another at the start
of the next, so up to twice the limit in a short burst.

**Sliding-window log.** Keep one sorted-set member per request, scored by its time. Remove members older than the
window, add the new one, and count. It's exact, but it stores one entry per request, so keep it for low limits.
In this version, rejected requests are recorded too, so a client that keeps hammering stays blocked.

For smooth rates at high volume, a **token bucket** (or GCRA) stores just two numbers per client, and is usually
run as a Lua script so the read and the update happen together.

## Sessions
Store session data in Redis under a long random ID (128 bits or more) and send only the ID, in an `HttpOnly`,
`Secure` cookie. Any app replica can then load any session, so the replicas stay stateless.

- `GETEX key EX 1800` reads the session and resets its TTL in one command: a **sliding expiry**, so active users
  stay signed in and idle sessions end after 30 minutes.
- Logging out is `DEL`, and it takes effect at once. A self-contained JWT stays valid until it expires, which is
  why many systems pair short-lived JWTs with server-side state like this.
- Frameworks do this for you: Spring Session Data Redis for Spring Boot, and session stores such as
  `connect-redis` for Express.

## Locks
`SET lock:nightly-report <token> NX PX 30000` takes a lock: `NX` only sets the key if it doesn't exist, and `PX`
makes it expire if the holder dies. Make the token random, and release the lock **only if you still hold it**:

- Redis 8.4+: `DELEX lock:nightly-report IFEQ <token>` deletes the key only if its value matches, in one command.
- Older versions: run the compare-and-delete as a Lua script, which Redis executes atomically:
  `if redis.call("get", KEYS[1]) == ARGV[1] then return redis.call("del", KEYS[1]) else return 0 end`.
- Never `GET` and then `DEL` from your code. Between the two calls your lock can expire and be taken by another
  worker, and you would delete *their* lock.

The deeper trap: if the work outlives the TTL, two workers run at once. A Redis lock is good for **efficiency**
(avoiding duplicate work). When duplicate work would corrupt data, also check a **fencing token**, a number that
increases on every acquisition, at the resource itself, or use the database's own locking.

## Running Redis in production
- **Persistence.** RDB writes periodic snapshots. AOF logs every write; with the default `appendfsync everysec`,
  a crash loses at most about a second of writes. A pure cache may need neither; sessions and rate limits
  usually want AOF.
- **Availability.** Replicas plus **Sentinel** give automatic failover. **Cluster** also shards keys across nodes
  (16,384 hash slots). Commands that touch several keys need them in one slot, which `{hash tags}` such as
  `rl:{asha}:16` arrange. Replication is asynchronous, so a failover can lose the latest writes, locks included.
- **Managed services:** Amazon ElastiCache, Azure Managed Redis and Google Cloud Memorystore run all of this for you.

## Worked example
Run `pip install redis fakeredis`, and save as `limits.py`:

```python
import json
import time
import uuid

import fakeredis  # with a server: redis.Redis(decode_responses=True)

r = fakeredis.FakeRedis(decode_responses=True, version=(8, 4))

# ---- 1. Fixed-window rate limiter ----
def allow(user, limit=5, window=60, now=None):
    now = time.time() if now is None else now
    key = f"rl:{user}:{int(now // window)}"
    pipe = r.pipeline()                # MULTI/EXEC: both commands run together
    pipe.incr(key)
    pipe.expire(key, window, nx=True)  # set the expiry only once (Redis 7+)
    count, _ = pipe.execute()
    return count <= limit

print("fixed window:", [allow("asha", now=1000.0 + i) for i in range(7)])
print("next window: ", allow("asha", now=1020.0))

# ---- 2. Sliding-window log in a sorted set ----
def allow_sliding(user, limit=3, window_ms=10_000, now_ms=None):
    now_ms = int(time.time() * 1000) if now_ms is None else now_ms
    key = f"rls:{user}"
    pipe = r.pipeline()
    pipe.zremrangebyscore(key, 0, now_ms - window_ms)  # forget requests older than the window
    pipe.zadd(key, {f"{now_ms}:{uuid.uuid4().hex[:8]}": now_ms})
    pipe.zcard(key)
    pipe.pexpire(key, window_ms)
    _, _, count, _ = pipe.execute()
    return count <= limit

print("sliding:", [allow_sliding("ravi", now_ms=t) for t in (0, 4000, 8000, 9000, 14500)])

# ---- 3. A session with a sliding expiry ----
def create_session(user_id):
    sid = uuid.uuid4().hex
    r.set(f"session:{sid}", json.dumps({"user": user_id, "roles": ["learner"]}), ex=1800)
    return sid

def load_session(sid):
    data = r.getex(f"session:{sid}", ex=1800)  # read and extend in one command
    return json.loads(data) if data else None

sid = create_session("7")
print("session:", load_session(sid), "| expires in about", round(r.ttl(f"session:{sid}") / 60), "min")
r.delete(f"session:{sid}")  # log out: the session is gone at once
print("after logout:", load_session(sid))

# ---- 4. A lock that only its owner can release ----
def acquire(name, ttl_ms=30_000):
    token = uuid.uuid4().hex
    return token if r.set(f"lock:{name}", token, nx=True, px=ttl_ms) else None

def release(name, token):
    return r.execute_command("DELEX", f"lock:{name}", "IFEQ", token) == 1  # Redis 8.4+

worker_a = acquire("nightly-report")
worker_b = acquire("nightly-report")
print("lock: a got it:", worker_a is not None, "| b got it:", worker_b is not None)
print("release with a wrong token:", release("nightly-report", "not-the-owner"))
print("release by its owner:", release("nightly-report", worker_a))
```

Run `python limits.py`. Expected output:

```text
fixed window: [True, True, True, True, True, False, False]
next window:  True
sliding: [True, True, True, False, True]
session: {'user': '7', 'roles': ['learner']} | expires in about 30 min
after logout: None
lock: a got it: True | b got it: False
release with a wrong token: False
release by its owner: True
```

The fixed window let five requests through, refused two, and reset in the next minute. The sliding window
refused the request at 9 s (the fourth in ten seconds), then allowed the one at 14.5 s once the first two had
aged out. The second worker couldn't take the lock, and a wrong token couldn't release it.

## Practice and self-review
- Call `allow("mei", now=1019.0)` five times and then `allow("mei", now=1020.0)` five times. How many requests
  got through in two seconds, and which limiter would have stopped that?
- Change `allow_sliding` so that rejected requests are not recorded. What does the hammering client see now?
- Release the lock with `GET` and `DEL` as two calls. Write down the timeline in which worker B loses its lock.
- Your rate-limit keys must work on Redis Cluster, and one script reads `rl:asha:16` and `rl:asha:17`. How do you
  name them?

## References
- [Redis: rate limiting with Redis](https://redis.io/docs/latest/develop/use-cases/rate-limiter/)
- [Redis `SET` command (NX, PX and the lock pattern)](https://redis.io/docs/latest/commands/set/)
- [Redis `DELEX` command](https://redis.io/docs/latest/commands/delex/)
- [Redis persistence](https://redis.io/docs/latest/operate/oss_and_stack/management/persistence/)
