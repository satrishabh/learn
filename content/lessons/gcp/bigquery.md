## Query with BigQuery

BigQuery is serverless: no clusters, you pay per data scanned or with reserved slots.

```sql
SELECT repo_name, COUNT(*) AS commits
FROM `bigquery-public-data.github_repos.sample_commits`
GROUP BY repo_name
ORDER BY commits DESC
LIMIT 10;
```

## Cost and performance

Cost and performance tips:

- Never `SELECT *`; BigQuery is columnar, so you pay for the columns you read
- **Partition** by date and **cluster** by frequently filtered columns
- Preview the bytes processed before running a query
- Use **materialized views** for repeated aggregations

BigQuery ML trains models in SQL: `CREATE MODEL ... OPTIONS(model_type='logistic_reg')`.