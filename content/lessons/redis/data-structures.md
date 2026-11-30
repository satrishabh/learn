## Run Redis and store data

```bash
docker run -d -p 6379:6379 redis:7
redis-cli
```

```text
SET lesson:42 '{"title":"Intro"}' EX 300   # string with 5-minute TTL
INCR views:lesson:42                        # atomic counter
HSET user:7 name Asha plan pro              # hash
LPUSH jobs email:7                          # list as a queue
SADD tags:42 docker k8s                     # set
ZINCRBY leaderboard 10 user:7               # sorted set
ZREVRANGE leaderboard 0 9 WITHSCORES        # top 10
```

## More data types

Also: streams (event log), pub/sub, geospatial indexes, HyperLogLog and JSON/vector search modules.