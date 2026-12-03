**Baseline:** Databricks with Unity Catalog, as documented in December 2026; MLflow 3. **Prerequisites:** "Delta Lake and the medallion architecture" in this topic.

## What you will learn
How Unity Catalog secures and tracks data, and where jobs, pipelines, MLflow and SQL warehouses fit.

## Unity Catalog: names, permissions and lineage
Unity Catalog uses a three-level namespace: `catalog.schema.table`. A catalog often maps to an environment such as `dev` or `prod`, and a schema to a domain such as `gold`. The same model covers views, volumes (governed folders of files), functions and ML models.

Permissions are granted in SQL and inherited downward. To read a table, a user needs `USE CATALOG`, `USE SCHEMA`, and `SELECT` on the table or its schema. Grant to **groups**, not individuals: when someone changes team, you change one membership and every grant follows.

Unity Catalog also records **lineage**: which notebooks, jobs and queries read and wrote each table, down to columns. Check it before changing a table, and in audits.

## Running the work
- **Lakeflow Jobs** (formerly Workflows) run notebooks, scripts and SQL as tasks with dependencies, schedules, retries and alerts. Use job or serverless compute, not an interactive cluster, and run as a service principal rather than a person.
- **Lakeflow pipelines** (formerly Delta Live Tables, built on Apache Spark Declarative Pipelines) let you declare tables and data-quality expectations; Databricks works out order and incremental updates.
- **Databricks SQL warehouses** give BI tools SQL compute that starts and scales on demand.

## MLflow for models
**MLflow** records each training run's parameters, metrics and artifacts, so you can compare runs and reproduce the best:

```python
import mlflow

with mlflow.start_run(run_name="baseline"):
    mlflow.log_param("model", "logistic_regression")
    mlflow.log_metric("val_auc", 0.81)
```

With Unity Catalog as the registry, a model gets a three-level name, the same permissions and lineage to its training data. Model Serving can expose a registered version as a REST endpoint.

## Worked example
```sql
GRANT USE CATALOG ON CATALOG main TO `data-analysts`;
GRANT USE SCHEMA ON SCHEMA main.gold TO `data-analysts`;
GRANT SELECT ON SCHEMA main.gold TO `data-analysts`;

SHOW GRANTS ON SCHEMA main.gold;

SELECT source_table_full_name, target_table_full_name, event_time
FROM system.access.table_lineage
WHERE target_table_full_name = 'main.gold.daily_completions'
ORDER BY event_time DESC
LIMIT 10;
```

`SHOW GRANTS` should list `data-analysts` with `USE SCHEMA` and `SELECT`; the catalog grant shows under `SHOW GRANTS ON CATALOG main`. Schema-level `SELECT` also covers tables created there later. The lineage query lists the tables that fed each write. System tables need a Unity Catalog-enabled workspace, and unless you are an account and metastore admin, someone must grant you `USE CATALOG` on `system` plus `USE SCHEMA` and `SELECT` on `system.access`.

## Practice and self-review
1. Grant read access to one Gold table only. Which three grants do you need?
2. `REVOKE` the schema-level `SELECT`, then confirm with `SHOW GRANTS`.
3. Explain why a scheduled job should run as a service principal, not your own user.

## References
- [Databricks: Unity Catalog](https://docs.databricks.com/aws/en/data-governance/unity-catalog/)
- [Databricks: Lakeflow Jobs](https://docs.databricks.com/aws/en/jobs/)
- [MLflow documentation](https://mlflow.org/docs/latest/)
