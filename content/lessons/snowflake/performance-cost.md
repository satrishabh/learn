## Performance and cost

**Performance**

- Check the **Query Profile** for spilling and poor pruning
- Add **clustering keys** to very large tables filtered on the same columns
- Use **Search Optimization** for point lookups, and the **Query Acceleration Service** for outlier queries
- Query results are cached for 24 hours. An identical query reuses the cached result without using warehouse
  credits, as long as the underlying data hasn't changed

## Cost

**Cost**

```sql
ALTER WAREHOUSE learn_wh SET AUTO_SUSPEND = 60 AUTO_RESUME = TRUE;

CREATE RESOURCE MONITOR monthly_cap WITH CREDIT_QUOTA = 100
  TRIGGERS ON 80 PERCENT DO NOTIFY ON 100 PERCENT DO SUSPEND;
ALTER WAREHOUSE learn_wh SET RESOURCE_MONITOR = monthly_cap;   -- a monitor does nothing until assigned

SELECT warehouse_name, SUM(credits_used) AS credits
FROM snowflake.account_usage.warehouse_metering_history
WHERE start_time > DATEADD(day, -30, CURRENT_TIMESTAMP())
GROUP BY 1 ORDER BY 2 DESC;
```

Right-size warehouses: scale **up** for complex queries and **out** (multi-cluster) for concurrency.