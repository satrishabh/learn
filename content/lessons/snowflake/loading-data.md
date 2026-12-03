**Baseline:** Snowflake as documented in December 2026; Snowflake CLI for `PUT`. **Prerequisites:** "Snowflake architecture" in this topic: virtual warehouses and separate storage and compute.

## What you will learn
How Snowflake organizes objects, how stages and file formats work, and how `COPY INTO` loads files safely, including JSON into a `VARIANT` column.

## Objects, and where files wait
**Databases** contain **schemas**, which contain tables and views, named as `database.schema.table`. A **virtual warehouse** supplies compute for loads and queries; data does not live in it.

Before loading, files sit in a **stage**:

- **Internal stages** keep files inside Snowflake. Upload with `PUT` from the Snowflake CLI (`snow sql`) or a driver. Each table also has a table stage (`@%table_name`) and each user a user stage (`@~`).
- **External stages** point to your cloud storage (S3, Azure Blob Storage or Google Cloud Storage), usually through a storage integration so no keys appear in SQL.

A **file format** object records how to parse files, such as CSV delimiters or JSON options.

## How COPY INTO behaves
- **Load metadata**: Snowflake remembers which files it loaded into each table for 64 days and skips them later, so rerunning a COPY does not duplicate rows. `FORCE = TRUE` overrides this.
- **Error handling**: `ON_ERROR` sets what happens on a bad record: `ABORT_STATEMENT` (the bulk-load default), `CONTINUE` or `SKIP_FILE`. Without a transformation, `VALIDATION_MODE = RETURN_ERRORS` checks files without loading them.

JSON loads into a `VARIANT` column. Query it with path syntax (`payload:user_id`) and cast with `::`.

## Worked example
```sql
CREATE WAREHOUSE IF NOT EXISTS learn_wh
  WAREHOUSE_SIZE = XSMALL AUTO_SUSPEND = 60 AUTO_RESUME = TRUE;
CREATE DATABASE IF NOT EXISTS learn;
USE SCHEMA learn.public;

CREATE FILE FORMAT IF NOT EXISTS json_fmt TYPE = JSON STRIP_OUTER_ARRAY = TRUE;
CREATE STAGE IF NOT EXISTS raw FILE_FORMAT = json_fmt;
CREATE TABLE IF NOT EXISTS events_raw (
  payload VARIANT, file_name STRING, loaded_at TIMESTAMP_LTZ);

-- from the Snowflake CLI (snow sql):
-- PUT file://./events/*.json @raw;

COPY INTO events_raw
FROM (SELECT $1, METADATA$FILENAME, METADATA$START_SCAN_TIME FROM @raw)
ON_ERROR = ABORT_STATEMENT;

SELECT payload:user_id::STRING AS user_id, payload:event::STRING AS event
FROM events_raw
LIMIT 10;
```

The first COPY returns one row per file with status `LOADED` and its row count. Run it again and you should see `Copy executed with 0 files processed.` The final query returns typed columns from the JSON.

## Continuous loading
**Snowpipe** runs COPY automatically on serverless compute when cloud storage sends an event notification. **Snowpipe Streaming** writes rows from applications directly, without staging files, at lower latency.

## Practice and self-review
1. Stage a file with one malformed record. Compare `ON_ERROR = CONTINUE` with the default.
2. Use the `COPY_HISTORY` table function to list the files loaded in the last hour.
3. Explain why loading raw JSON into `VARIANT` and typing it later is safer than mapping every field at load time.

## References
- [Snowflake: overview of data loading](https://docs.snowflake.com/en/user-guide/data-load-overview)
- [Snowflake: COPY INTO table](https://docs.snowflake.com/en/sql-reference/sql/copy-into-table)
