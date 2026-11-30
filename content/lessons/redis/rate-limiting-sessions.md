## Rate limiting

**Fixed-window rate limiter:**

```python
def allow(user, limit=100, window=60):
    key = f'rl:{user}:{int(time.time() // window)}'
    count = r.incr(key)
    if count == 1:
        r.expire(key, window)
    return count <= limit
```

## Sessions

- **Sessions**: store session data with a TTL and share it across stateless app replicas
- **Distributed locks**: `SET lock:job NX EX 30` (and release only if you still own it)
- **High availability**: Redis Sentinel or Redis Cluster; managed options are ElastiCache, Azure Cache for Redis and Memorystore
- **Persistence**: RDB snapshots and/or AOF logs