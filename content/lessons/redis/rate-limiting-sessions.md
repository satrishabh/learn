## Rate limiting

**Fixed-window rate limiter:**

```python
def allow(user, limit=100, window=60):
    key = f'rl:{user}:{int(time.time() // window)}'
    pipe = r.pipeline()               # MULTI/EXEC: both commands run together
    pipe.incr(key)
    pipe.expire(key, window, nx=True) # set the expiry only once (Redis 7+)
    count, _ = pipe.execute()
    return count <= limit
```

Sending `INCR` and `EXPIRE` as two separate calls is a classic bug: if the process stops between them, the key
never expires and the user stays blocked. Run them in one transaction, as here, or in a Lua script.

## Sessions

- **Sessions**: store session data with a TTL and share it across stateless app replicas
- **Distributed locks**: `SET lock:job NX EX 30` (and release only if you still own it)
- **High availability**: Redis Sentinel or Redis Cluster; managed options are ElastiCache, Azure Cache for Redis and Memorystore
- **Persistence**: RDB snapshots and/or AOF logs