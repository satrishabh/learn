## Streaming in practice

Process data incrementally as it arrives.

```python
(spark.readStream
   .format('cloudFiles')                      # Auto Loader
   .option('cloudFiles.format', 'json')
   .option('cloudFiles.schemaLocation', '/Volumes/main/meta/schemas/events')
   .load('/Volumes/main/raw/events')
   .writeStream
   .option('checkpointLocation', '/Volumes/main/meta/checkpoints/events')
   .trigger(availableNow=True)
   .toTable('main.bronze.events'))
```

## Checkpoints and pipelines

Checkpoints give exactly-once processing. **Lakeflow Declarative Pipelines** (formerly Delta Live Tables) let you declare tables with data-quality expectations:

```python
import dlt

@dlt.table
@dlt.expect_or_drop('valid_user', 'user_id IS NOT NULL')
def silver_events():
    return dlt.read_stream('bronze_events')
```