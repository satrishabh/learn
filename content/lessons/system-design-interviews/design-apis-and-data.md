**Baseline:** HTTP semantics as in RFC 9110; the data model is run on PostgreSQL 19.0 (through PGlite 0.6.1).
**Prerequisites:** step 1, scoping the requirements of the URL shortener.

## What interviewers check

After scoping, a strong candidate turns the requirements into a short API and a data model that **tell the same
story**. Interviewers check that you:

- define a **few operations**, each mapped to a requirement, with inputs, outputs and errors;
- choose **identifiers** on purpose: what users see, what is unique, what can't be guessed;
- design the data around its **access patterns**: which key each operation reads or writes by;
- think about **retries, pagination and deletion** before they become bugs.

## The API

Start with the core path and one or two supporting calls:

```text
POST   /links                 body: { longUrl, alias?, expiresAt? }   header: Idempotency-Key
       -> 201 Created, Location: /links/{code}, body: { code, shortUrl, expiresAt }
       -> 409 Conflict if the alias is taken;  422 if longUrl is not a valid URL
GET    /{code}                -> 302 Found, Location: <longUrl>
                              -> 404 if unknown;  410 Gone if expired or deleted
GET    /links?pageSize=50&pageToken=...   -> { links: [...], nextPageToken }
DELETE /links/{code}          -> 204 No Content
```

The details are where the marks are:

- **302 or 301?** A `301 Moved Permanently` may be cached by browsers, so repeat clicks never reach you. That
  saves load but breaks click counting and lets a stale redirect outlive a deleted link. A `302 Found` (or `307`)
  sends every click to you. Name the trade-off and pick one from the requirements.
- **Retries:** a client that times out on `POST /links` will retry. With an `Idempotency-Key` header, the server
  returns the first result instead of creating a second link. Step 6 covers how that works.
- **Pagination:** use an opaque `pageToken` (a cursor), not page numbers. Offsets get slower as they grow, and
  rows shift when new links arrive between pages.

## The data model

Ask what each operation reads and writes, and by which key:

| Operation | Access pattern | What the model needs |
|---|---|---|
| Redirect (hot) | Get one link by `code` | Primary key on `code` |
| Create | Insert, fail if the code exists | Uniqueness on `code` |
| List my links | One owner's links, newest first, a page at a time | Index on `(owner_id, created_at, code)` |
| Retry a create | Find the earlier result by owner and key | Unique `(owner_id, idempotency_key)` |

**Generating codes:** seven random base-62 characters give 62^7, about 3.5 × 10^12 codes. Random codes are hard to
enumerate. A sequential id encoded in base 62 is shorter and never collides, but it reveals volume and lets
people walk through every link. With random codes, insert and retry on the rare unique-key conflict.

**Deletion:** a soft delete (`deleted_at`) keeps a code from being reused for a different destination, which
protects the "a link never changes" requirement.

## Worked example

The model as PostgreSQL DDL, a collision on create, and page 2 of "my links".

```sql
SET TimeZone = 'UTC';

CREATE TABLE links (
  code       text PRIMARY KEY,                 -- the short code: the main read is by this key
  long_url   text NOT NULL,
  owner_id   bigint NOT NULL,
  created_at timestamptz NOT NULL,
  expires_at timestamptz,                      -- NULL: never expires
  deleted_at timestamptz                       -- soft delete: the code is never reused
);
-- Serves "list my links, newest first", page by page
CREATE INDEX links_by_owner ON links (owner_id, created_at DESC, code DESC);

-- Makes "create" safe to retry: one link per (owner, Idempotency-Key)
CREATE TABLE create_requests (
  owner_id        bigint NOT NULL,
  idempotency_key text   NOT NULL,
  code            text   NOT NULL REFERENCES links,
  PRIMARY KEY (owner_id, idempotency_key)
);

INSERT INTO links (code, long_url, owner_id, created_at) VALUES
  ('aZ3kP9q', 'https://example.com/a', 42, '2026-11-01 09:00Z'),
  ('bQ7mT2x', 'https://example.com/b', 42, '2026-11-02 09:00Z'),
  ('cR1nV8w', 'https://example.com/c', 42, '2026-11-03 09:00Z');

INSERT INTO links (code, long_url, owner_id, created_at)
VALUES ('aZ3kP9q', 'https://example.com/other', 7, now());

-- Page 2 of "my links", two per page. Page 1 ended at bQ7mT2x, so that row is the cursor
SELECT code, created_at
FROM links
WHERE owner_id = 42 AND deleted_at IS NULL
  AND (created_at, code) < ('2026-11-02 09:00Z', 'bQ7mT2x')
ORDER BY created_at DESC, code DESC
LIMIT 2;
```

Expected output in `psql`:

```text
ERROR:  duplicate key value violates unique constraint "links_pkey"
DETAIL:  Key (code)=(aZ3kP9q) already exists.
  code   |       created_at
---------+------------------------
 aZ3kP9q | 2026-11-01 09:00:00+00
(1 row)
```

- The second insert reuses a code, and the primary key rejects it. The service catches this, generates a new
  random code and tries again. For a custom alias it returns `409 Conflict` instead.
- The page query is **keyset pagination**: "rows after this cursor", with the cursor encoded in `pageToken`. The
  index matches the `WHERE` and `ORDER BY`, so each page costs about the same however deep you go. Page 2 has one
  row, and an empty `nextPageToken` tells the client it has reached the end.

## Traps

- **Choosing a database before listing access patterns.**
- **An API that doesn't match the requirements**, such as an update endpoint when links must never change.
- **Sequential, guessable ids** for things that should be private.

## Interview questions

The arithmetic was done in Python 3.15.2, and the SQL was run on PostgreSQL 19.0 through PGlite 0.6.1, on the
worked example's `links` table filled with 200,000 links for one owner. Timings are from a laptop; compare them
with each other, not with a production database.

**Q: With seven-character random codes, how likely is a collision?**
There are 62^7 = 3,521,614,606,208 codes. With 1 billion links already stored, a new random code collides with
probability 10^9 / 3.52 × 10^12, about 0.028%, so one insert in roughly 3,500 needs a retry. Over the whole
process of creating those billion links, the birthday estimate n² / 2N gives about 142,000 collisions in total.
That's why the design inserts and retries on a unique-key error, instead of checking first.

**Q: How long is a sequential id encoded in base 62?**
Short: with the alphabet `0-9A-Za-z`, id 1,000,000,000 encoded as `15ftgG`, six characters, because 62^5 is only
about 916 million. Five characters last up to id 916,132,831 (`zzzzz`). Short and collision-free, but anyone can
count your links or walk through them, which is the trade-off against random codes.

**Q: Why use a cursor instead of `OFFSET` for "my links"?**
`OFFSET 190000 LIMIT 50` read 190,050 index entries to return 50, and took about 115 ms here; the keyset query
`(created_at, code) < (cursor)` read exactly 50 and took about 0.1 ms. `EXPLAIN ANALYZE` showed an index scan on
`links_by_owner` for both, but only the keyset query could start at the right place. (Not an index-only scan:
`deleted_at` isn't in the index, so each entry still visits the table.) Offset pages also shift when new links arrive
between requests, so a user sees a row twice or misses one.

**Q: Why does the cursor include `code`, not just `created_at`?**
Because timestamps can tie. With two links at 09:00 on 2 November (`a` and `b`) and one at 09:00 on 1 November
(`c`), page 1 returned `b`. Paging on `created_at < '2026-11-02 09:00'` alone then returned `c`, skipping `a`
entirely. The tuple cursor `(created_at, code) < ('2026-11-02 09:00', 'b')` returned `a`. The tie-breaker must be
unique, and the index must end with it.

**Q: Your codes mix upper and lower case. What can go wrong in the database?**
In PostgreSQL, `'aZ3kP9q' = 'AZ3KP9Q'` was `false`, so the primary key treats them as different codes, as base 62
needs. MySQL's default collation, `utf8mb4_0900_ai_ci`, is case-insensitive (`ci`), so the same two codes would
collide on a unique key, and a lookup could return the wrong link. Use a binary or case-sensitive collation for the
code column there, or generate codes from one case only (base 36).

**Q: How much storage does a link need?**
Measure instead of guessing: 200,000 links with random codes and 61-character URLs took 22 MB of table and 19 to
23 MB of indexes across runs (random inserts split the primary key's pages differently), about 220 to 240 bytes
per link including the primary key and the owner index. At 1 billion links that's roughly 240 GB before replicas
and backups, and real URLs are often longer. Indexes can cost as much as the data, so count them in the
estimate.

## Practise it

**Practice:** Add "expire a link early" and "count clicks per day" to the design. Write the new endpoints with
status codes. Then change the data model: where do click counts live, and with what key? Explain why you wouldn't
update a counter column on `links` on every redirect.

## References
- [RFC 9110: HTTP semantics (methods and status codes)](https://www.rfc-editor.org/rfc/rfc9110.html)
- [AIP-158: pagination](https://google.aip.dev/158)
- [PostgreSQL: constraints](https://www.postgresql.org/docs/current/ddl-constraints.html)
