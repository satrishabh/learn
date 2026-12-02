**Baseline:** Snowflake as documented in December 2026. Masking policies, row access policies and access history
need Enterprise Edition or higher. **Prerequisites:** "Snowflake architecture" and "Databases, stages and loading
data" in this topic; the examples use the `learn` database and `learn_wh` warehouse.

## What you will learn
How Snowflake's role-based access control works, and how to design roles that stay manageable. Then how to
protect sensitive columns and rows with policies, how people and services should sign in, and how to see who
read what.

## Roles own objects and receive privileges
In Snowflake, privileges are granted to **roles**, and roles are granted to users or to other roles. A user
works with one primary role at a time, and gets every privilege of that role and of the roles below it.

To query a table, a role needs a privilege at every level of the path, not just on the table:
- `USAGE` on the warehouse, to run anything at all;
- `USAGE` on the database **and** on the schema;
- `SELECT` on the table or view.

A missing `USAGE` on the schema is the classic "object does not exist or not authorized" error: Snowflake hides
objects you can't reach.

Built-in roles have separate jobs. `ACCOUNTADMIN` is for account settings and billing; give it to very few
people, with MFA. `SECURITYADMIN` manages grants, `USERADMIN` creates users and roles, and `SYSADMIN` owns
warehouses and databases. Grant every custom role to `SYSADMIN`, so administrators can still manage what that
role creates.

A pattern that scales: **access roles** hold privileges on objects (`learn_read`, `learn_write`), and
**functional roles** match jobs (`analyst`, `data_engineer`) and are granted access roles. A new hire then gets
one role, and a new table gets its grants in one place. **Future grants** (`ON FUTURE TABLES IN SCHEMA`) cover
tables created later, which `ON ALL TABLES` does not.

## Policies protect data where it lives
A **masking policy** is a function that runs every time a column is read, whoever reads it, from any tool. Test
roles with `IS_ROLE_IN_SESSION('PII_READER')` rather than `CURRENT_ROLE() = 'PII_READER'`. The first also
matches when the user's role inherits `PII_READER`; the second checks one role name exactly, so it breaks
silently when someone reorganises the role hierarchy. `IS_ROLE_IN_SESSION` also counts **secondary roles**, which
a user may have set to `ALL`, so test a policy with `USE SECONDARY ROLES NONE`.

A **row access policy** returns `TRUE` for the rows a role may see. Drive it from a small mapping table (role to
region, for example) rather than hard-coding names, so access changes are data changes.

For many columns, **tag-based masking** scales better: tag columns as `pii`, attach a masking policy to the tag,
and every tagged column is masked. **Sensitive data classification** can scan tables and suggest which columns
hold personal data, but review its suggestions before relying on them.

## Sign-in, auditing and sharing
- **People**: Snowflake has phased out password-only sign-in; the last phase is enforced per account from August
  to October 2026. People use single sign-on or a password with multi-factor authentication.
- **Services** (pipelines, BI tools, dbt jobs): create users with `TYPE = SERVICE`, which can't use passwords, and
  use key-pair authentication, OAuth or workload identity federation.
- **Network policies** restrict sign-in to known IP ranges or private connectivity.
- **Access history** (`SNOWFLAKE.ACCOUNT_USAGE.ACCESS_HISTORY`) records which columns each query read and wrote.
  It answers "who read the email column last month?" in an audit.
- **Secure data sharing** gives another account read access to live tables without copying them. Share secure
  views when you want to hide rows or the view's definition.

## Worked example
A walkthrough: it needs Enterprise Edition and a role with `SECURITYADMIN` and `SYSADMIN` privileges. Replace
`jane` with a real user. It assumes `SYSADMIN` owns the `learn` database.

```sql
USE ROLE SECURITYADMIN;
CREATE ROLE IF NOT EXISTS analyst;
CREATE ROLE IF NOT EXISTS pii_reader;
GRANT ROLE analyst TO ROLE SYSADMIN;
GRANT ROLE pii_reader TO ROLE SYSADMIN;

GRANT USAGE ON WAREHOUSE learn_wh TO ROLE analyst;
GRANT USAGE ON DATABASE learn TO ROLE analyst;
GRANT USAGE ON SCHEMA learn.public TO ROLE analyst;
GRANT SELECT ON ALL TABLES IN SCHEMA learn.public TO ROLE analyst;
GRANT SELECT ON FUTURE TABLES IN SCHEMA learn.public TO ROLE analyst;
GRANT ROLE analyst TO USER jane;

USE ROLE SYSADMIN;
USE SCHEMA learn.public;
CREATE TABLE IF NOT EXISTS learners (user_id NUMBER, email STRING, region STRING);
INSERT INTO learners VALUES (7, 'asha@example.com', 'IN'), (8, 'ravi@example.com', 'UK');

CREATE MASKING POLICY IF NOT EXISTS email_mask AS (v STRING) RETURNS STRING ->
  CASE WHEN IS_ROLE_IN_SESSION('PII_READER') THEN v
       ELSE REGEXP_REPLACE(v, '.+@', '***@') END;
ALTER TABLE learners MODIFY COLUMN email SET MASKING POLICY email_mask;

USE ROLE analyst;
USE SECONDARY ROLES NONE;     -- test with analyst's privileges only
SELECT * FROM learn.public.learners ORDER BY user_id;
```

What to look for:
- As `analyst`, the emails come back as `***@example.com`. The data is unchanged; only the result is masked.
- Run `GRANT ROLE pii_reader TO ROLE analyst;` as `SECURITYADMIN` and query again: the emails appear, because
  `IS_ROLE_IN_SESSION` sees the inherited role.
- `SHOW GRANTS TO ROLE analyst;` lists each privilege. Remove the schema `USAGE` grant and the `SELECT` fails with
  "does not exist or not authorized".

## Practice and self-review
1. Write a row access policy, driven by a `region_access (role_name, region)` mapping table, so `analyst` sees
   only `IN` learners. Attach it with `ALTER TABLE ... ADD ROW ACCESS POLICY ... ON (region)`.
2. Rewrite the masking policy with `CURRENT_ROLE() IN ('PII_READER')`. After the grant above, what does
   `analyst` see now, and why?
3. Create the table `learners_2027` in `learn.public`. Can `analyst` read it? Which grant made the difference?
4. Query `ACCESS_HISTORY` for reads of `LEARNERS.EMAIL` in the last day. Why might a recent query be missing?

## References
- [Snowflake: overview of access control](https://docs.snowflake.com/en/user-guide/security-access-control-overview)
- [Snowflake: using dynamic data masking](https://docs.snowflake.com/en/user-guide/security-column-ddm-use)
- [Snowflake: row access policies](https://docs.snowflake.com/en/user-guide/security-row-intro)
- [Snowflake: access history](https://docs.snowflake.com/en/user-guide/access-history)
