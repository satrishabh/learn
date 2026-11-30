## Tune Spark jobs

- Read the **Spark UI**: look for skewed tasks, spills and huge shuffles
- Enable **Adaptive Query Execution** (default) to handle skew and coalesce partitions
- **Broadcast** small tables in joins: `df.join(broadcast(small), 'id')`
- Use **liquid clustering** or Z-ordering on filter columns, and `OPTIMIZE` regularly
- Prefer **Photon** and serverless compute for SQL workloads
- Avoid Python UDFs where built-in functions exist
- **Cost**: auto-terminate clusters, use job clusters (not all-purpose) for pipelines, Spot instances for workers, and cluster policies to cap sizes

## Start with the Spark UI

Before changing settings, open the Spark UI for the slow job and find the stage that takes the longest. Fix the largest cost first, then measure again.