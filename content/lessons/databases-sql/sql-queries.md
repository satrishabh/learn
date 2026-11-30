## Summarize data with SQL

```sql
SELECT t.name,
       COUNT(l.id) AS lessons,
       RANK() OVER (ORDER BY COUNT(l.id) DESC) AS rnk
FROM topics t
LEFT JOIN lessons l ON l.topic_id = t.id
GROUP BY t.name;
```

## Read the query

`LEFT JOIN` keeps every topic even when it has no lessons, so its count is 0 rather than the topic disappearing. `RANK()` gives topics with equal counts the same rank.