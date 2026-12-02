**Baseline:** PostgreSQL 19.0 (run through PGlite 0.6.1), with the session time zone set to UTC.
**Prerequisites:** gaps and islands (step 6).

Product and analytics interviews are full of time: monthly revenue, daily active users, retention cohorts and
sessions. The SQL is short. The marks go to candidates who pin down the time zone, the boundaries and the empty
periods before writing it.

## Types and time zones

| Type | Stores | Use for |
|---|---|---|
| `date` | A calendar day | Birthdays, business days, report dates |
| `timestamp` | A date and time with no zone | Rarely the right choice for events |
| `timestamptz` | An absolute instant, stored as UTC | Events: signups, orders, clicks |

`timestamptz` is displayed, compared with dates and truncated **in the session's `TimeZone` setting**. So "which
month did this happen in?" depends on that setting. Ask "calendar month in which time zone?" and then say it in
the query:

- `date_trunc('month', ts, 'Asia/Kolkata')` truncates in a named zone (the three-argument form).
- `ts AT TIME ZONE 'Asia/Kolkata'` converts an instant into that zone's local `timestamp`.

A signup at `2026-01-31 23:10 UTC` is in January in UTC but in February in India, which changes its cohort.

## Bucketing and boundaries

- **Bucket** with `date_trunc('month', ts)`. It returns a timestamp (for a `date` input, a `timestamptz`), so add
  `::date` when you want a plain date.
- **Don't group by `EXTRACT(MONTH FROM ts)` alone.** It merges January 2025 with January 2026. Keep the year, or
  use `date_trunc`.
- **Filter with half-open ranges:** `ts >= '2026-03-01' AND ts < '2026-04-01'`. `BETWEEN '2026-03-01' AND
  '2026-03-31'` stops at midnight at the start of 31 March, so it drops almost a whole day of events. The
  half-open form also lets an index on `ts` be used, which wrapping `ts` in a function does not (step 8).
- **Arithmetic:** `date - date` is an integer number of days. `timestamp - timestamp` is an `interval`;
  `EXTRACT(EPOCH FROM interval)` turns it into seconds.

## Fill the missing periods

`GROUP BY day` only returns days that have rows. A chart of daily signups with no row for a quiet Sunday is
wrong. Generate the full calendar and left join the facts to it:

```sql
SELECT d::date AS day, COUNT(e.user_id) AS events
FROM generate_series(date '2026-02-14', date '2026-02-18', interval '1 day') AS d
LEFT JOIN events e
  ON e.occurred_at >= d AND e.occurred_at < d + interval '1 day'
GROUP BY d
ORDER BY d;
```

Count a column from the right-hand table (`COUNT(e.user_id)`), not `COUNT(*)`, or an empty day counts as 1. Called
with dates and an interval, `generate_series` returns `timestamptz`, hence the `::date`. MySQL has no
`generate_series`; use a recursive CTE or a calendar table there.

## Retention cohorts

A cohort query answers "of the users who joined in month M, what share came back in month M + k?". Build it in
stages and say them out loud:

1. **Cohort:** each user's signup month.
2. **Activity:** each user's active months, as an offset from the cohort month. Use `DISTINCT` so a user counts
   once per month, however many events they have.
3. **Grid:** every cohort crossed with every offset you report, so a month with no returning users shows 0
   instead of disappearing.
4. **Share:** active users divided by cohort size. In PostgreSQL `7 / 2` is `3`: integer division truncates.
   Write `100.0 * active / size`, and round.

## Sessionise events

"A session ends after 30 minutes of inactivity" is the flag-and-sum pattern from the previous lesson:

```sql
WITH flagged AS (
  SELECT user_id, occurred_at,
    CASE WHEN occurred_at - LAG(occurred_at) OVER (PARTITION BY user_id ORDER BY occurred_at)
              <= interval '30 minutes' THEN 0 ELSE 1 END AS new_session
  FROM clicks
)
SELECT user_id, occurred_at,
  SUM(new_session) OVER (PARTITION BY user_id ORDER BY occurred_at) AS session_no
FROM flagged
ORDER BY user_id, occurred_at;
```

On a user's first event, `LAG` is `NULL`, the comparison is unknown, and the `ELSE` branch starts session 1. Group
by `user_id, session_no` for each session's start, end and event count.

## Worked example

```sql
SET TimeZone = 'UTC';
CREATE TABLE users (
  user_id      int PRIMARY KEY,
  signed_up_at timestamptz NOT NULL
);
CREATE TABLE events (
  user_id     int NOT NULL REFERENCES users,
  occurred_at timestamptz NOT NULL
);
INSERT INTO users VALUES
  (1, '2026-01-05 09:00+00'), (2, '2026-01-20 18:30+00'), (3, '2026-01-31 23:10+00'),
  (4, '2026-02-02 08:00+00'), (5, '2026-02-14 12:00+00');
INSERT INTO events VALUES
  (1, '2026-01-06 10:00+00'), (1, '2026-02-03 10:00+00'), (1, '2026-02-17 11:00+00'),
  (1, '2026-03-02 09:00+00'), (2, '2026-02-25 20:00+00'), (3, '2026-03-15 07:45+00'),
  (4, '2026-03-01 00:30+00'), (5, '2026-02-15 16:00+00');
```

Monthly cohorts, and the share active one and two months after signup:

```sql
WITH cohorts AS (
  SELECT user_id, date_trunc('month', signed_up_at)::date AS cohort_month
  FROM users
),
activity AS (
  SELECT DISTINCT
    c.cohort_month,
    e.user_id,
    (EXTRACT(YEAR FROM e.occurred_at) * 12 + EXTRACT(MONTH FROM e.occurred_at))
      - (EXTRACT(YEAR FROM c.cohort_month) * 12 + EXTRACT(MONTH FROM c.cohort_month)) AS month_offset
  FROM cohorts c
  JOIN events e ON e.user_id = c.user_id
),
sizes AS (
  SELECT cohort_month, COUNT(*) AS cohort_size
  FROM cohorts
  GROUP BY cohort_month
),
grid AS (
  SELECT s.cohort_month, s.cohort_size, m.month_offset
  FROM sizes s
  CROSS JOIN generate_series(1, 2) AS m(month_offset)
)
SELECT
  g.cohort_month,
  g.cohort_size,
  g.month_offset,
  COUNT(a.user_id) AS active_users,
  ROUND(100.0 * COUNT(a.user_id) / g.cohort_size, 1) AS pct_active
FROM grid g
LEFT JOIN activity a
  ON a.cohort_month = g.cohort_month
 AND a.month_offset = g.month_offset
GROUP BY g.cohort_month, g.cohort_size, g.month_offset
ORDER BY g.cohort_month, g.month_offset;
```

Expected result:

```text
 cohort_month | cohort_size | month_offset | active_users | pct_active
--------------+-------------+--------------+--------------+------------
 2026-01-01   |           3 |            1 |            2 |       66.7
 2026-01-01   |           3 |            2 |            2 |       66.7
 2026-02-01   |           2 |            1 |            1 |       50.0
 2026-02-01   |           2 |            2 |            0 |        0.0
```

- User 1 has two February events but counts once, thanks to `DISTINCT`.
- The February cohort's month 2 (April) has no events at all. The grid keeps that row with 0.
- User 3 signed up at 23:10 UTC on 31 January. With the session in `Asia/Kolkata`, that is 1 February: the
  January cohort shrinks to 2 users and the February cohort grows to 3. That is why you state the time zone first.

## Practise it

**Practice:** Using the same tables, return daily active users for every day from 1 to 7 March 2026, showing 0 on
days with no events. Then change it to weekly buckets with `date_trunc('week', ...)` and say which day a week
starts on.

## References
- [Date/time functions: `date_trunc`, `EXTRACT`, `AT TIME ZONE`](https://www.postgresql.org/docs/current/functions-datetime.html)
- [Date/time types and time zones](https://www.postgresql.org/docs/current/datatype-datetime.html)
- [Set-returning functions: `generate_series`](https://www.postgresql.org/docs/current/functions-srf.html)
