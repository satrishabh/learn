## Access and governance

**Role-based access control** with a role hierarchy:

```sql
CREATE ROLE analyst;
GRANT USAGE ON WAREHOUSE learn_wh TO ROLE analyst;
GRANT USAGE ON DATABASE learn TO ROLE analyst;
GRANT USAGE ON SCHEMA learn.public TO ROLE analyst;
GRANT SELECT ON ALL TABLES IN SCHEMA learn.public TO ROLE analyst;
GRANT ROLE analyst TO USER jane;
```

## Protect sensitive data

**Protect sensitive data**

```sql
CREATE MASKING POLICY email_mask AS (v STRING) RETURNS STRING ->
  CASE WHEN CURRENT_ROLE() IN ('ADMIN') THEN v ELSE REGEXP_REPLACE(v, '.+@', '***@') END;
ALTER TABLE users MODIFY COLUMN email SET MASKING POLICY email_mask;
```

- **Row access policies** filter rows per role
- **Object tagging** and automatic **classification** find PII
- **Access history** shows who read what
- **Secure data sharing** shares live data with other accounts without copying