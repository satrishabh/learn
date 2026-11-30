## How Snowflake is built

Snowflake separates **storage** (compressed micro-partitions) from **compute** (virtual warehouses) and **cloud services** (metadata, security, optimization). Warehouses scale independently, auto-suspend when idle, and many can query the same data without contention.

## Why it matters for cost

Because storage and compute are separate, you pay for compute while a warehouse runs. Auto-suspend and right-sized warehouses are the first cost controls to set.