**Baseline:** PostgreSQL 19 with `psql`. **Prerequisites:** Basic programming. To run the example you need PostgreSQL and `psql`.

## What you will learn
How to turn a domain into tables, keys and constraints, and how normalization keeps each fact in one place.

## Tables and keys
Each table holds one kind of thing, and each row one instance. A **primary key** identifies a row and never changes; usually it is generated, with natural identifiers such as `slug` kept `UNIQUE`. A **foreign key** records a relationship: `REFERENCES topics (id)` means each lesson's topic exists. The database rejects orphans and, by default, refuses to delete a referenced topic. Another `ON DELETE` action changes that: `CASCADE` deletes the lessons too, and `SET NULL` clears their `topic_id`.

## Relationships
- **One-to-many**: a topic has many lessons, so the foreign key goes on `lessons`.
- **Many-to-many**: lessons and tags. Add a junction table, `lesson_tags`, keyed by both foreign keys.

## Constraints and normalization
`NOT NULL`, `UNIQUE`, `CHECK` and foreign keys hold for every writer, including batch jobs. Application checks alone miss race conditions.

Normalization means storing each fact once. If every lesson copied its topic name, a rename would touch many rows, and a missed row would contradict the rest. Keep one value per column (no `'sql,joins'` strings), and put each attribute in the table whose key it describes. Denormalize only for a measured slow read, and plan how the copy stays correct.

## Worked example
Save as `model.sql` and run `psql -f model.sql` against an empty database.

```sql
CREATE TABLE topics (
  id   BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL
);

CREATE TABLE lessons (
  id       BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  topic_id BIGINT NOT NULL REFERENCES topics (id),
  title    TEXT NOT NULL
);

CREATE TABLE tags (
  id   BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name TEXT NOT NULL UNIQUE
);

CREATE TABLE lesson_tags (
  lesson_id BIGINT REFERENCES lessons (id) ON DELETE CASCADE,
  tag_id    BIGINT REFERENCES tags (id),
  PRIMARY KEY (lesson_id, tag_id)
);

INSERT INTO topics (slug, name) VALUES ('sql', 'Databases and SQL');
INSERT INTO lessons (topic_id, title) VALUES (1, 'Relational modelling'), (1, 'Joins');
INSERT INTO tags (name) VALUES ('modelling'), ('starter');
INSERT INTO lesson_tags VALUES (1, 1), (1, 2), (2, 2);

SELECT l.title, string_agg(t.name, ', ' ORDER BY t.name) AS tags
FROM lessons l
JOIN lesson_tags lt ON lt.lesson_id = l.id
JOIN tags t ON t.id = lt.tag_id
GROUP BY l.id, l.title
ORDER BY l.id;

INSERT INTO lessons (topic_id, title) VALUES (99, 'Orphan');
```

Expected output, after the `CREATE` and `INSERT` lines:

```text
        title         |        tags
----------------------+--------------------
 Relational modelling | modelling, starter
 Joins                | starter
(2 rows)

ERROR:  insert or update on table "lessons" violates foreign key constraint "lessons_topic_id_fkey"
DETAIL:  Key (topic_id)=(99) is not present in table "topics".
```

## Practice and self-review
1. Run `DELETE FROM topics WHERE id = 1;`. Why does it fail?
2. A teammate adds `topic_name` to `lessons` to skip a join. What can go wrong?

## References
- [PostgreSQL: constraints](https://www.postgresql.org/docs/current/ddl-constraints.html)
