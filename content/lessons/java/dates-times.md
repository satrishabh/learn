**Baseline:** Java 25; everything here behaves the same on Java 21. The `java.time` API arrived in Java 8 (JEP 150,
which delivered JSR 310). **Prerequisites:** "Records, enums and sealed types: modelling data with pattern matching".

## What you will learn

- Which type to use: `Instant`, `LocalDate`, `LocalDateTime`, `ZonedDateTime`, `Duration` and `Period`.
- How time zones turn one instant into different local dates and times, and what happens at daylight-saving changes.
- Date arithmetic that surprises people: month ends, `Period.between` against `ChronoUnit.between`, a day against
  24 hours.
- Formatting and parsing with `DateTimeFormatter`, and the `YYYY` bug.
- Testing code that depends on "now" by passing a `Clock`.

Where this shows up: expiry dates, trials and subscriptions, reminders in the user's time zone, reports "per day",
timestamps in logs, APIs and databases. Interviews ask "what is the difference between `LocalDateTime` and
`Instant`?", "why was `java.util.Date` replaced?" and "how do you test code that calls `now()`?".

## Choosing a type

The package summary describes each type in a sentence, and its advice is to use the simplest one that fits: "Where
possible, it is recommended to use a simpler class without a time-zone."

| Type | What it holds | Example use |
|---|---|---|
| `Instant` | a point on the time-line, "essentially a numeric timestamp"; printed in UTC | when an event happened: logs, `createdAt` |
| `LocalDate` | a date with no time and no zone | a birthday, a due date, a trial's last day |
| `LocalTime` | a time with no date | an opening time, a daily reminder time |
| `LocalDateTime` | a date and time with no zone | a time "as seen on a wall clock" before you know where |
| `ZonedDateTime` | a date and time with a `ZoneId` such as `Europe/Paris` | calculations that must follow a region's rules |
| `Duration` | time-based amount: seconds and nanoseconds | a timeout, a lesson length |
| `Period` | date-based amount: years, months, days | a 14-day trial, a 1-year subscription |

```mermaid
flowchart TD
    accTitle: Choosing a java.time type
    accDescr: If you need the exact moment something happened, use Instant. If you need a calendar date only, use LocalDate. If you need a date and time that people in a place see, use ZonedDateTime with the place's ZoneId. Use LocalDateTime only for a wall-clock time whose zone is not known yet.
    Q1{"An exact moment, such as when an event happened?"} -->|yes| I["Instant"]
    Q1 -->|no| Q2{"Only a calendar date?"}
    Q2 -->|yes| D["LocalDate"]
    Q2 -->|no| Q3{"Do you know the place?"}
    Q3 -->|yes| Z["ZonedDateTime with a ZoneId"]
    Q3 -->|"not yet"| L["LocalDateTime, then add the zone"]
```

All of them are immutable: `plusDays`, `withHour` and the rest return a new object, and the package summary states
"All the classes are immutable and thread-safe." Forgetting to use the return value (`date.plusDays(1);` on its own)
is a common bug.

`LocalDateTime` is the type most often misused. Its Javadoc says it "does not store or represent a time-zone" and "cannot
represent an instant on the time-line without additional information such as an offset or time-zone". Storing "when
did this happen" as a `LocalDateTime` loses the information needed to compare events from servers or users in
different zones; store an `Instant` and convert when you display it.

## Time zones

A `ZoneId` such as `Asia/Kolkata` or `America/New_York` names a geographical region, "an area where a specific set of
rules for finding the offset from UTC/Greenwich apply"; in many regions the offset changes during the year. One instant has a different local date and time in each zone (line 1 of the worked example:
the same instant is already 1 February in Kolkata but still 31 January in New York).

Daylight saving creates two awkward cases, which the `ZonedDateTime` Javadoc calls a gap and an overlap:

- **Gap** (clocks go forward): some local times don't exist. The Javadoc's strategy is that a local time in the gap is
  "shifted forwards by the length of the Gap". Line 4: 02:30 on 8 March 2026 in New York becomes 03:30.
- **Overlap** (clocks go back): some local times happen twice. The earlier offset is used unless a previous offset
  can be kept, and `withEarlierOffsetAtOverlap()` and `withLaterOffsetAtOverlap()` choose explicitly. Line 5: 01:30
  on 1 November 2026 exists at `-04:00` and at `-05:00`, one hour apart.

**A day is not always 24 hours.** `plusDays` "operates on the local time-line", keeping the wall-clock time, while
`plusHours` "operates on the instant time-line". The `plusHours` Javadoc says: "adding one day is not the same as
adding 24 hours". Line 4 starts at noon the day before the change: `plusDays(1)` gives noon, `plusHours(24)` gives
13:00. `Period` and `Duration` behave the same way: the `Period` Javadoc says a `Duration` of one day "is always
exactly 24 hours", while a `Period` "will add a conceptual day, trying to maintain the local time".

## Date arithmetic

- **Month ends clamp.** `plusMonths` adjusts "the day-of-month to the last valid day if necessary"; the Javadoc's own
  example is 2007-03-31 plus one month giving 2007-04-30. So adding one month twice is not the same as adding two
  months (line 2: 28 March against 31 March).
- **`Period.between`** gives years, months and days, the way a person counts (line 3: `P1Y2M17D`).
- **`ChronoUnit.X.between`** gives a single number of whole units (line 3: 443 days, or 14 whole months).
- **`Duration.between`** works on time-based values such as `Instant` and `ZonedDateTime` (line 5).
- `Duration` and `Period` print in ISO-8601 form: `PT1H35M` is 1 hour 35 minutes, `P1Y2M` is 1 year 2 months
  (line 6). `toMinutesPart()` (since Java 9) gives the minutes left after whole hours.

## Formatting and parsing

`DateTimeFormatter` is "immutable and thread-safe", so one instance can be shared as a constant. Every type's
`toString` already uses ISO-8601 (`2026-02-01`, `2026-01-31T20:00:00Z`), and `LocalDate.parse("2026-02-01")` reads it
back, which is what JSON APIs and databases usually want. For people, use a pattern:

- **Pass a `Locale` when the output has text.** `ofPattern(String)` uses "the default FORMAT locale", so month and day
  names change with the machine. `ofPattern("EEE d MMM uuuu, HH:mm", Locale.ENGLISH)` gives `Sun 1 Feb 2026, 01:30`
  everywhere (line 7).
- **`u` or `y` for the year, never `Y`.** In the pattern table `u` is "year", `y` is "year-of-era" and `Y` is
  "week-based-year". The week-based year differs near New Year: line 7 formats 29 December 2025 as 2026 with
  `YYYY`.
- **`MM` is month, `mm` is minute; `HH` is the hour of day (0 to 23), `hh` the clock hour of am/pm (1 to 12), used
  with `a`.**

## Testing with a Clock

Code that calls `LocalDate.now()` or `Instant.now()` gives a different answer each run, so its tests either can't
check the result or fail on certain days. The `Clock` Javadoc gives the fix: "Best practice for applications is to
pass a Clock into any method that requires the current instant and time-zone."

- In production, pass `Clock.systemUTC()` or `Clock.system(zone)`.
- In tests, pass `Clock.fixed(instant, zone)`, and move time with `Clock.offset(clock, duration)`.
- The `now()` methods have an overload that takes a `Clock`: `Instant.now(clock)`, `LocalDate.now(clock)`,
  `ZonedDateTime.now(clock)`.

Line 8 checks a 14-day trial on its last day and a day later without waiting a day.

## Old date classes

Before Java 8 there were `java.util.Date`, `Calendar` and `java.text.SimpleDateFormat`. `Date` is mutable (it has
`setTime`), and `SimpleDateFormat`'s Javadoc warns: "Date formats are not synchronized", so a formatter shared between
threads "must be synchronized externally". When an older API needs a `Date`, convert at the edge: `Date.from(instant)` and `date.toInstant()`
(both since Java 8). `Date.from` truncates to milliseconds, since `Date` stores no finer precision.

## Common mistakes

- `LocalDateTime` for timestamps of events; use `Instant`.
- `LocalDate.now()` without a `Clock` or zone, so the "today" depends on the server's default zone.
- Calling `plusDays` and ignoring the result.
- Adding `Duration.ofDays(1)` to a `ZonedDateTime` when the user means "same time tomorrow".
- `YYYY` instead of `uuuu` or `yyyy` in a pattern; `mm` instead of `MM`.
- `ofPattern` with month names and no `Locale`.
- Sharing a `SimpleDateFormat` between threads.

## Worked example

`DatesAndTimes.java` uses a fixed `Clock`, so its output is the same on every run and every machine.

```java
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.Period;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import java.time.temporal.ChronoUnit;
import java.util.Locale;

public class DatesAndTimes {
    // Code that needs "now" takes a Clock, so a test can fix the time.
    record Trial(LocalDate start, Period length) {
        LocalDate lastDay() { return start.plus(length).minusDays(1); }
        boolean isActive(Clock clock) { return !LocalDate.now(clock).isAfter(lastDay()); }
    }

    public static void main(String[] args) {
        ZoneId kolkata = ZoneId.of("Asia/Kolkata");
        ZoneId newYork = ZoneId.of("America/New_York");
        Clock clock = Clock.fixed(Instant.parse("2026-01-31T20:00:00Z"), kolkata);

        // 1 One instant, three local views of it.
        Instant now = Instant.now(clock);
        System.out.println("1 " + now + " is " + now.atZone(kolkata) + " and " + now.atZone(newYork)
                + "; LocalDate.now(clock) = " + LocalDate.now(clock));

        // 2 Date arithmetic: months clamp to the last valid day.
        LocalDate jan31 = LocalDate.of(2026, 1, 31);
        System.out.println("2 " + jan31 + " plus 1 month = " + jan31.plusMonths(1)
                + ", plus 1 month twice = " + jan31.plusMonths(1).plusMonths(1)
                + ", plus 2 months = " + jan31.plusMonths(2));

        // 3 Period (calendar) against ChronoUnit (a single unit).
        LocalDate joined = LocalDate.of(2024, 11, 15);
        LocalDate today = LocalDate.of(2026, 2, 1);
        System.out.println("3 Period.between = " + Period.between(joined, today)
                + ", DAYS.between = " + ChronoUnit.DAYS.between(joined, today)
                + ", MONTHS.between = " + ChronoUnit.MONTHS.between(joined, today));

        // 4 Daylight saving: New York clocks go forward at 02:00 on 2026-03-08.
        ZonedDateTime saturdayNoon = ZonedDateTime.of(LocalDateTime.of(2026, 3, 7, 12, 0), newYork);
        System.out.println("4 plusDays(1)  = " + saturdayNoon.plusDays(1));
        System.out.println("  plusHours(24) = " + saturdayNoon.plusHours(24));
        System.out.println("  02:30 does not exist, so it becomes " + ZonedDateTime.of(LocalDateTime.of(2026, 3, 8, 2, 30), newYork));

        // 5 The autumn overlap: 01:30 on 2026-11-01 happens twice.
        ZonedDateTime overlap = ZonedDateTime.of(LocalDateTime.of(2026, 11, 1, 1, 30), newYork);
        System.out.println("5 " + overlap + ", later offset " + overlap.withLaterOffsetAtOverlap()
                + ", " + Duration.between(overlap, overlap.withLaterOffsetAtOverlap()) + " apart");

        // 6 Duration (time-based) and Period (date-based) print as ISO-8601.
        Duration lesson = Duration.ofMinutes(95);
        System.out.println("6 " + lesson + " = " + lesson.toHours() + " h " + lesson.toMinutesPart() + " min; "
                + Period.ofMonths(14) + " normalized = " + Period.ofMonths(14).normalized());

        // 7 Formatting and parsing: pass a Locale for text, and use u (year), not Y (week-based year).
        DateTimeFormatter display = DateTimeFormatter.ofPattern("EEE d MMM uuuu, HH:mm", Locale.ENGLISH);
        System.out.println("7 " + now.atZone(kolkata).format(display) + " | "
                + LocalDate.parse("03/02/2026", DateTimeFormatter.ofPattern("dd/MM/uuuu")));
        LocalDate dec29 = LocalDate.of(2025, 12, 29);
        System.out.println("  " + dec29 + " with uuuu: " + dec29.format(DateTimeFormatter.ofPattern("uuuu", Locale.UK))
                + ", with YYYY: " + dec29.format(DateTimeFormatter.ofPattern("YYYY", Locale.UK)));

        // 8 A Clock makes "now" testable.
        Trial trial = new Trial(LocalDate.of(2026, 2, 1), Period.ofDays(14));
        Clock lastDay = Clock.fixed(Instant.parse("2026-02-14T10:00:00Z"), kolkata);
        Clock dayAfter = Clock.offset(lastDay, Duration.ofDays(1));
        System.out.println("8 trial ends " + trial.lastDay() + "; active on the last day: " + trial.isActive(lastDay)
                + ", a day later: " + trial.isActive(dayAfter));
    }
}
```

Output on JDK 25 (the same on JDK 21):

```text
1 2026-01-31T20:00:00Z is 2026-02-01T01:30+05:30[Asia/Kolkata] and 2026-01-31T15:00-05:00[America/New_York]; LocalDate.now(clock) = 2026-02-01
2 2026-01-31 plus 1 month = 2026-02-28, plus 1 month twice = 2026-03-28, plus 2 months = 2026-03-31
3 Period.between = P1Y2M17D, DAYS.between = 443, MONTHS.between = 14
4 plusDays(1)  = 2026-03-08T12:00-04:00[America/New_York]
  plusHours(24) = 2026-03-08T13:00-04:00[America/New_York]
  02:30 does not exist, so it becomes 2026-03-08T03:30-04:00[America/New_York]
5 2026-11-01T01:30-04:00[America/New_York], later offset 2026-11-01T01:30-05:00[America/New_York], PT1H apart
6 PT1H35M = 1 h 35 min; P14M normalized = P1Y2M
7 Sun 1 Feb 2026, 01:30 | 2026-02-03
  2025-12-29 with uuuu: 2025, with YYYY: 2026
8 trial ends 2026-02-14; active on the last day: true, a day later: false
```

What to notice:

- **Line 1:** one `Instant`, two different dates; `LocalDate.now(clock)` uses the clock's zone, Kolkata.
- **Line 2:** month ends clamp, so the order of additions matters.
- **Line 4:** across the spring change, `plusDays(1)` keeps 12:00; `plusHours(24)` lands on 13:00.
- **Line 5:** the same local time, two offsets, one hour apart.
- **Line 7:** `YYYY` printed the wrong year for 29 December 2025.
- **Line 8:** the trial's rule is tested on two days without a real calendar.

## Practice and self-review

1. Change line 4 to use `plus(Period.ofDays(1))` and `plus(Duration.ofDays(1))`. Which matches `plusDays` and which
   matches `plusHours`?
2. Replace the fixed clock with `Clock.systemDefaultZone()` and run it twice. Which lines change?
3. Print `YYYY` and `uuuu` for each day from 26 December 2026 to 4 January 2027, with `Locale.UK` and with
   `Locale.US`. On which days do they differ, and why do the two locales disagree?
4. The Practice room exercise for this lesson asks you to schedule daily study reminders in a learner's time zone,
   across a daylight-saving change.

Self-review: can you explain why a `LocalDateTime` can't tell you which of two events happened first, when they were
recorded in different zones?

## References

- [JEP 150: Date & Time API (Java 8, JSR 310)](https://openjdk.org/jeps/150)
- [java.time package summary (JDK 25): the types, immutable and thread-safe, use the simplest class](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/time/package-summary.html)
- [Instant (JDK 25 API): a point on the time-line, ISO-8601 toString](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/time/Instant.html)
- [LocalDate (JDK 25 API): plusMonths clamps to the last valid day, ofInstant (since 9)](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/time/LocalDate.html)
- [LocalDateTime (JDK 25 API): no time-zone, not an instant](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/time/LocalDateTime.html)
- [ZonedDateTime (JDK 25 API): gaps and overlaps, plusDays on the local time-line, plusHours on the instant time-line](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/time/ZonedDateTime.html)
- [ZoneId (JDK 25 API)](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/time/ZoneId.html)
- [Duration (JDK 25 API): time-based amount, toMinutesPart (since 9)](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/time/Duration.html)
- [Period (JDK 25 API): date-based amount, how it differs from Duration at daylight saving, normalized](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/time/Period.html)
- [ChronoUnit (JDK 25 API): between](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/time/temporal/ChronoUnit.html)
- [DateTimeFormatter (JDK 25 API): pattern letters u, y and Y, ofPattern and the default locale, immutable and thread-safe](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/time/format/DateTimeFormatter.html)
- [Clock (JDK 25 API): pass a Clock into methods that need the current time, fixed and offset](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/time/Clock.html)
- [Date (JDK 25 API): from(Instant) and toInstant (since 1.8)](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/Date.html)
- [SimpleDateFormat (JDK 25 API): date formats are not synchronized](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/text/SimpleDateFormat.html)
