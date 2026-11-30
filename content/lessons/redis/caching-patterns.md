## Cache-aside caching

**Cache-aside** (most common):

```python
def get_topic(slug):
    cached = r.get(f'topic:{slug}')
    if cached:
        return json.loads(cached)
    topic = db.load_topic(slug)
    r.set(f'topic:{slug}', json.dumps(topic), ex=600)
    return topic
```

## Other caching patterns

Other patterns: **write-through** (update cache on write), **write-behind** (async writes to DB).

Pitfalls:

- **Invalidation**: delete the key on update and keep TTLs as a safety net
- **Stampede**: many misses at once; use locks or early refresh
- **Hot keys**: replicate or add a local in-process cache
- **Never** treat the cache as the source of truth