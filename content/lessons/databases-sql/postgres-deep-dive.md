## PostgreSQL in depth

PostgreSQL is the most popular choice for new applications.

- **JSONB** with GIN indexes for semi-structured data
- **Full-text search**: `to_tsvector` / `to_tsquery`
- **CTEs and recursive queries** for hierarchies
- **Partitioning** for very large tables
- **Extensions**: pgvector (AI embeddings), PostGIS (geo), pg_stat_statements (query stats)

```sql
SELECT query, calls, mean_exec_time
FROM pg_stat_statements
ORDER BY mean_exec_time DESC
LIMIT 10;
```

## Operating PostgreSQL

**Operations**: connection pooling (PgBouncer), autovacuum tuning, point-in-time recovery backups, read replicas.