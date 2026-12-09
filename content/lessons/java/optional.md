**Baseline:** Java 25; everything here behaves the same on Java 21. **Prerequisites:** "Streams: pipelines,
laziness and collectors".

## What you will learn

- What `Optional` is for, in the JDK's own words, and where it doesn't belong.
- Creating one: `Optional.of`, `Optional.ofNullable` and `Optional.empty`.
- Using one without `get()`: `map`, `flatMap`, `filter`, `orElse`, `orElseGet`, `orElseThrow`.
- Why `orElse` runs its argument even when a value is present, and when that matters.
- The Java 9 to 11 additions: `or`, `ifPresentOrElse`, `stream` (9), `orElseThrow()` (10) and `isEmpty` (11).

Where this shows up: Spring Data's `findById` returns an `Optional`, and so do `Stream.findFirst`, `Stream.max`
and many JDK lookups. Interviews ask "why use `Optional` instead of `null`?", "what is the difference between `orElse`
and `orElseGet`?" and "should a field be `Optional`?".

## What it is for

The `Optional` Javadoc states the intent: it "is primarily intended for use as a method return type where there is a
clear need to represent "no result," and where using null is likely to cause errors." A method that returns
`Optional<Course>` tells every caller, in its signature, that there may be no course, and the compiler makes them
deal with it before they can reach the `Course`.

The same paragraph adds a rule: "A variable whose type is Optional should never itself be null; it should always
point to an Optional instance." Return `Optional.empty()`, never `null`, from a method declared to return
`Optional`.

## Creating one

| Call | Gives |
|---|---|
| `Optional.of(value)` | an `Optional` holding `value`; throws `NullPointerException` if `value` is `null` |
| `Optional.ofNullable(value)` | empty if `value` is `null`, otherwise holding it |
| `Optional.empty()` | an empty `Optional` |

Use `of` when `null` would be a bug, and `ofNullable` at the edge where `null` comes in, such as a `Map.get` or an
older API (line 7 of the worked example).

## Using one

Say what to do with a value, and what to use when there isn't one, in one chain:

```mermaid
flowchart LR
    accTitle: An Optional chain
    accDescr: findCourse(slug) gives an Optional of Course. map(Course::title) turns a present course into its title; an empty Optional stays empty. orElse("not found") returns the title if present, otherwise the fallback text.
    F["findCourse(slug): Optional#lt;Course#gt;"] -->|"present"| M["map(Course::title): Optional#lt;String#gt;"]
    F -->|"empty"| E["stays empty"]
    M --> O["orElse(#quot;not found#quot;)"]
    E --> O
    O --> R["a String, never null"]
```

- **`map(f)`** applies `f` to a present value. If `f` returns `null`, the result is empty: the Javadoc says map
  returns its result "as if by ofNullable". Line 3 uses this for a course with no mentor email.
- **`flatMap(f)`** is for an `f` that itself returns an `Optional`, such as a second lookup. `map` would give an
  `Optional<Optional<Mentor>>`.
- **`filter(p)`** keeps the value only if it matches (line 4).
- **`orElse(x)`**, **`orElseGet(supplier)`**, **`orElseThrow(...)`** end the chain with a plain value.
- **`ifPresentOrElse(action, emptyAction)`** (since Java 9) runs one of two actions.

**Avoid `get()`.** It throws `NoSuchElementException` when empty, so `isPresent()` followed by `get()` is just a
null check with extra steps. The Javadoc of `get()` says: "The preferred alternative to this method is
orElseThrow()". The no-argument `orElseThrow()` (since Java 10) does the same thing but its name says what happens.

## `orElse` against `orElseGet`

Java evaluates a method's arguments before it calls the method (JLS 15.12.4: "Second, the argument expressions are
evaluated"). So `orElse(expensiveDefault())` calls `expensiveDefault()` **every time**, even when the value is
present and the default is thrown away. `orElseGet(Optionals::expensiveDefault)` passes a supplier, which runs only
when the `Optional` is empty. Line 2 counts it: one default built by `orElse`, none by `orElseGet`, both on a present
value.

- Constant or already computed fallback: `orElse("not found")`.
- Fallback that costs something (a database call, building an object, logging): `orElseGet`.

## Absence as an error

When "not found" means the request was wrong, don't invent a default. `orElseThrow(() -> new CourseNotFound(slug))`
throws your own exception, with a message that says what was missing. Line 5 shows it, and the
plain `orElseThrow()` with its message "No value present".

## Java 9 to 11 additions

- **`or(supplier)`** (9): if empty, try another `Optional`-returning source. Line 6 falls back from the live
  catalogue to the archive.
- **`stream()`** (9): an `Optional` as a stream of zero or one element. `flatMap(Optional::stream)` turns a stream
  of `Optional`s into a stream of the values that are present (line 6).
- **`ifPresentOrElse`** (9), **`orElseThrow()`** (10), **`isEmpty()`** (11).

## Where not to use it

The Javadoc's intent is return types. In practice:

- **Not for fields.** A field can just be `null` behind a getter that returns `Optional`. `Optional` is declared as
  `public final class Optional<T> extends Object`, so it does not implement `Serializable`.
- **Not for parameters.** A caller can still pass `null` for an `Optional` parameter, and every caller has to wrap its
  value. Overload the method, or accept a nullable value and document it.
- **Not around collections.** Return an empty list, not `Optional<List<Course>>`: an empty list already means
  "nothing".
- **Not for identity or locking.** The Javadoc calls `Optional` "a value-based class" whose equal instances are
  interchangeable, so don't compare with `==` or synchronize on one.
- **Primitives:** `OptionalInt`, `OptionalLong` and `OptionalDouble` avoid boxing. `IntStream.average()` returns an
  `OptionalDouble`, as the streams lesson showed.

## Common mistakes

- Returning `null` from a method declared to return `Optional`.
- `if (opt.isPresent()) { ... opt.get() ... }` instead of `map`/`orElse`/`ifPresent`.
- `Optional.of(x)` where `x` may be `null`.
- `orElse(callThatCostsSomething())` on a value that is usually present.
- `map` where the function returns an `Optional`, giving `Optional<Optional<T>>`: use `flatMap`.
- `Optional` fields, parameters and `Optional<List<T>>`.

## Worked example

`Optionals.java` looks up courses and mentors in maps that may have no entry, and shows each `Optional` operation
with a present and an empty value.

```java
import java.util.List;
import java.util.Map;
import java.util.NoSuchElementException;
import java.util.Optional;

public class Optionals {
    record Course(String slug, String title, String mentorEmail) {}

    record Mentor(String email, String name) {}

    static final Map<String, Course> COURSES = Map.of(
            "streams", new Course("streams", "Streams", "meera@example.com"),
            "records", new Course("records", "Records", null),                 // no mentor yet
            "generics", new Course("generics", "Generics", "ravi@example.com"));
    static final Map<String, Mentor> MENTORS = Map.of("meera@example.com", new Mentor("meera@example.com", "Meera"));
    static final Map<String, Course> ARCHIVE = Map.of("applets", new Course("applets", "Applets (archived)", null));

    // A lookup that may find nothing returns Optional, never null.
    static Optional<Course> findCourse(String slug) { return Optional.ofNullable(COURSES.get(slug)); }
    static Optional<Course> findArchived(String slug) { return Optional.ofNullable(ARCHIVE.get(slug)); }
    static Optional<Mentor> findMentor(String email) { return Optional.ofNullable(MENTORS.get(email)); }

    static int defaultsBuilt = 0;
    static String expensiveDefault() { defaultsBuilt++; return "Untitled"; }

    static class CourseNotFound extends RuntimeException {
        private static final long serialVersionUID = 1L;
        CourseNotFound(String slug) { super("no course with slug " + slug); }
    }

    public static void main(String[] args) {
        // 1 map and orElse: describe what to do with a value, and what to use without one.
        for (String slug : List.of("streams", "kotlin"))
            System.out.println("1 " + slug + ": " + findCourse(slug).map(Course::title).orElse("not found"));

        // 2 orElse always evaluates its argument; orElseGet calls the supplier only when empty.
        findCourse("streams").map(Course::title).orElse(expensiveDefault());
        int afterOrElse = defaultsBuilt;
        findCourse("streams").map(Course::title).orElseGet(Optionals::expensiveDefault);
        System.out.println("2 defaults built: after orElse " + afterOrElse + ", after orElseGet " + (defaultsBuilt - afterOrElse));

        // 3 map with a null result gives an empty Optional; flatMap chains lookups that return Optional.
        for (String slug : List.of("streams", "records", "generics", "kotlin")) {
            String mentor = findCourse(slug)
                    .map(Course::mentorEmail)          // null email -> empty
                    .flatMap(Optionals::findMentor)    // findMentor already returns Optional
                    .map(Mentor::name)
                    .orElse("no mentor");
            System.out.print((slug.equals("streams") ? "3 " : ", ") + slug + " -> " + mentor);
        }
        System.out.println();

        // 4 filter keeps the value only if it matches.
        System.out.println("4 streams course by Meera? " + findCourse("streams").filter(c -> "meera@example.com".equals(c.mentorEmail())).isPresent()
                + ", records course by Meera? " + findCourse("records").filter(c -> "meera@example.com".equals(c.mentorEmail())).isPresent());

        // 5 orElseThrow: no value is an error the caller should hear about.
        try {
            findCourse("kotlin").orElseThrow(() -> new CourseNotFound("kotlin"));
        } catch (CourseNotFound e) {
            System.out.println("5 " + e.getMessage());
        }
        try {
            findCourse("kotlin").orElseThrow();
        } catch (NoSuchElementException e) {
            System.out.println("  orElseThrow(): NoSuchElementException: " + e.getMessage());
        }

        // 6 or (Java 9): try a second source; stream (Java 9): drop the empty ones.
        System.out.println("6 applets: " + findCourse("applets").or(() -> findArchived("applets")).map(Course::title).orElse("not found"));
        List<String> found = List.of("streams", "kotlin", "generics", "rust").stream()
                .map(Optionals::findCourse)
                .flatMap(Optional::stream)
                .map(Course::title)
                .toList();
        System.out.println("  found " + found);
        findCourse("records").ifPresentOrElse(c -> System.out.println("  ifPresentOrElse: " + c.title()), () -> System.out.println("  none"));

        // 7 of(null) throws; ofNullable(null) is empty.
        try {
            Optional.of(COURSES.get("kotlin"));
        } catch (NullPointerException e) {
            System.out.println("7 Optional.of(null): NullPointerException; ofNullable(null).isEmpty(): " + Optional.ofNullable(null).isEmpty());
        }
    }
}
```

Output on JDK 25 (the same on JDK 21):

```text
1 streams: Streams
1 kotlin: not found
2 defaults built: after orElse 1, after orElseGet 0
3 streams -> Meera, records -> no mentor, generics -> no mentor, kotlin -> no mentor
4 streams course by Meera? true, records course by Meera? false
5 no course with slug kotlin
  orElseThrow(): NoSuchElementException: No value present
6 applets: Applets (archived)
  found [Streams, Generics]
  ifPresentOrElse: Records
7 Optional.of(null): NullPointerException; ofNullable(null).isEmpty(): true
```

What to notice:

- **Line 2:** `orElse` built a default it then ignored; `orElseGet` didn't build one.
- **Line 3:** three different reasons for "no mentor" (no email, an email with no mentor, no course) handled by one
  chain with no `null` checks.
- **Line 6:** `or` found the archived course; `flatMap(Optional::stream)` dropped the two slugs with no course.
- **Line 7:** `Optional.of(null)` throws; `ofNullable(null)` is empty.

## Practice and self-review

1. Rewrite line 3's chain with `if` statements and `null` checks. How many checks do you need?
2. Make `findCourse` return `null` for "kotlin". Which lines now fail, and how?
3. Use `ifPresentOrElse` to print a course's mentor or "unassigned".
4. The Practice room exercise for this lesson asks you to build a learner's display name from several optional
   sources.

Self-review: can you explain why `orElse(expensiveDefault())` runs `expensiveDefault()` even when the value is
present?

## References

- [Optional (JDK 25 API): intent, value-based class, map, flatMap, filter, orElse, orElseGet, orElseThrow (since 10), or, stream and ifPresentOrElse (since 9), isEmpty (since 11)](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/Optional.html)
- [Spring Data Commons API: CrudRepository.findById returns Optional](https://docs.spring.io/spring-data/commons/docs/current/api/org/springframework/data/repository/CrudRepository.html)
- [JLS 25, 15.12.4: run-time evaluation of method invocation (arguments are evaluated before the call)](https://docs.oracle.com/javase/specs/jls/se25/html/jls-15.html#jls-15.12.4)
