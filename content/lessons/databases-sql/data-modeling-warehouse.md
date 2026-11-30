## Model data for analysis

Analytical databases use **star schemas**:

- **Fact tables**: events and measures (`fact_lesson_completion`)
- **Dimension tables**: descriptive context (`dim_user`, `dim_topic`, `dim_date`)

```sql
SELECT d.month, t.category, COUNT(*) AS completions
FROM fact_lesson_completion f
JOIN dim_date d  ON f.date_key = d.date_key
JOIN dim_topic t ON f.topic_key = t.topic_key
GROUP BY d.month, t.category;
```

## Changing attributes

Handle changing attributes with **Slowly Changing Dimensions** (Type 2 keeps history). Build these transformations with **dbt** on Snowflake, Databricks or BigQuery.