**Baseline:** Java 25; everything here behaves the same on Java 21. **Prerequisites:** "Types, variables and
operators": you can declare variables, do arithmetic and compile and run a class.

## What you will learn

- Choosing between `if`, the four loops, `break` and `continue`, including a labelled `break` that leaves two loops
  at once.
- The old `switch` statement and its fall-through, and the switch expressions that arrived in Java 14 (JEP 361):
  arrow labels, several labels on one case, `yield`, and the compiler's check that every case is covered.
- How a method call works: Java copies the argument values into a new stack frame. That explains why a method can
  change an array's contents but not the caller's variable.
- Overloading, and the three phases the compiler uses to pick an overload. Then varargs and the traps they bring.
- Recursion: base cases, and why very deep recursion ends in `StackOverflowError`.

Where this shows up: mapping a status to the next action, validating input, retry loops and report totals are
control flow in every service. Interviews ask "is Java pass by value?", "what does this overloaded call print?" and
"why does this switch return the wrong value?" All three are below, with real output.

## Branches and loops

`if` and `else` choose between blocks. The conditional operator `cond ? a : b` chooses between two **values**, so
use it when both branches produce a value, and `if` when they do work.

| Loop | Use it when |
|---|---|
| `while (cond) { ... }` | You don't know the count in advance, for example retrying until a call succeeds. |
| `do { ... } while (cond);` | The body must run at least once, for example asking for input. |
| `for (int i = 0; i < n; i++)` | You need the index. |
| `for (int m : minutes)` | You need each element of an array or an `Iterable` and no index (JLS 14.14.2). |

`break` leaves the innermost loop or `switch`. `continue` skips to the next pass of the innermost loop (JLS 14.15,
14.16). To leave an outer loop, put a label on it and write `break label;`. The worked example's `firstLongDay`
uses `break search;` to stop both loops at the first long day. Without the label, `break` would only end the inner
loop, and the outer loop would keep searching.

A method that returns a value must return on every path, and the compiler does not reason about your conditions:

```java
static String grade(int score) {
    if (score >= 50) {
        return "pass";
    } else if (score < 50) {
        return "retry";
    }
}
```

```text
NoReturn.java:8: error: missing return statement
    }
    ^
1 error
```

To you, the two conditions cover every `int`, but the compiler treats them as two separate tests. Write a plain
`else`.

## `switch`: statements, fall-through and switch expressions

The **old switch statement** uses `case X:` labels. Execution starts at the matching label and runs on through every
later case until it reaches a `break`. This is called fall-through, and JLS 14.11.3 warns that it causes subtle
bugs. Sometimes it is what you want: in the worked example, level 3 unlocks projects, labs and lessons. Usually it is
a forgotten `break`. `javac -Xlint:fallthrough` (or `-Xlint:all`) reports each case that is entered by falling
through:

```text
StudyPlan.java:35: warning: [fallthrough] possible fall-through into case
            case 2:
            ^
```

**Switch expressions** became a standard feature in Java 14 (JEP 361), after previews in Java 12 (JEP 325) and
13 (JEP 354). They added:

- **Arrow labels**, `case X ->`. They never fall through, and they work in switch statements too.
- **Several labels on one case:** `case "video", "reading" -> 10;`.
- **`switch` as an expression** that produces a value. A case whose right side is a block hands back its value with
  `yield` (JLS 14.21).
- **An exhaustiveness check.** A switch expression must cover every possible value, or it does not compile
  (JLS 15.28.1). With an enum selector, listing every constant is enough, and you need no `default`.

```java
return switch (status) {
    case NOT_STARTED -> "start";
    case IN_PROGRESS -> "continue";
};
```

```text
Missing.java:4: error: the switch expression does not cover all possible input values
        return switch (status) {
               ^
1 error
```

That compile error is the main reason to prefer a switch expression for enums. Add a constant, and every switch
that forgot it stops compiling.

**Run-time cases.** If the enum gains a constant after the switch was compiled, there is no matching label at run
time, and the switch throws `MatchException` (JLS 15.28.2; the class exists since Java 21). We compiled a switch
over three constants, recompiled only the enum with a fourth, and ran it on JDK 25 and JDK 21:

```text
Exception in thread "main" java.lang.MatchException
	at Steps.main(Steps.java:4)
```

A `null` selector throws `NullPointerException`, unless the switch has a `case null`. `case null`, type patterns
and guards came with pattern matching for switch in Java 21 (JEP 441) and are taught in "Records, enums and sealed types: modelling data with pattern matching".

**Which types can you switch on?** Without patterns: `char`, `byte`, `short`, `int`, their wrapper classes,
`String` and enums (JLS 14.11). A `long`, `float`, `double` or `boolean` selector needs primitive patterns, a
**preview** feature in Java 25 (JEP 507, third preview). Without `--enable-preview`, javac 25 says so:

```text
LongSel.java:3: error: primitive patterns are a preview feature and are disabled by default.
        return switch (bytes) {
                      ^
  (use --enable-preview to enable primitive patterns)
1 error
```

## Methods and how arguments are passed

A method has a name, parameters, a return type (or `void`) and a body. For each call, the JVM creates an activation
frame holding the argument values and the method's local variables (JLS 15.12.4.5). The parameters are new variables
that start with **copies** of the argument values.

- For a primitive like `int count`, the copy is the number. Assigning `count = 0` inside the method changes the copy
  only.
- For an array or other object, the copy is the **reference**. The method can change the object it points to:
  `minutes[0] = 0` is visible to the caller. Assigning `minutes = new int[] {99}` only points the method's copy at
  a new array.

So Java is pass by value, and for objects the value is a reference. Line 5 of the worked example shows both effects.

## Overloading and how the compiler picks

Overloads are methods with the same name and different parameter lists. The compiler chooses one at compile time,
in up to three phases (JLS 15.12.2). It stops at the first phase that finds an applicable method:

```mermaid
flowchart TD
    accTitle: How javac picks an overloaded method
    accDescr: Phase 1 looks for methods that apply without boxing, unboxing or varargs, allowing widening such as int to long. If none apply, phase 2 also allows boxing and unboxing. If none apply, phase 3 also allows varargs. In the first phase that finds candidates, the most specific method is chosen. If no phase finds one, the call does not compile.
    C["call: pick(5)"] --> P1{"Phase 1: widening only, no boxing or varargs"}
    P1 -->|found| M["choose the most specific"]
    P1 -->|none| P2{"Phase 2: also allow boxing and unboxing"}
    P2 -->|found| M
    P2 -->|none| P3{"Phase 3: allow varargs"}
    P3 -->|found| M
    P3 -->|none| E["compile error"]
```

With `pick(long)`, `pick(Integer)` and `pick(int...)`:

- `pick(5)` chooses `long`. Widening `int` to `long` is allowed in phase 1, and boxing to `Integer` waits for phase 2.
- `pick(Integer.valueOf(5))` chooses `Integer` in phase 1, because the types match exactly.
- `pick()` and `pick(5, 6)` only match the varargs method.

Overloads that differ only in boxing or varargs surprise readers. Prefer different names, such as `findById` and
`findByEmail`, when the meanings differ.

## Varargs

`int... minutes` lets callers pass zero or more `int`s, or an `int[]`. Inside the method, `minutes` is an `int[]`.
Only the last parameter can be varargs. Two traps:

- `Arrays.asList(week)` with an `int[] week` gives a list of **one** element, the array itself. `asList` takes a
  generic `T...`, and a type argument cannot be a primitive type, so `T` becomes `int[]`. With an `Integer[]` you
  get one element per value.
- A caller can pass `null` as the whole array. Decide whether to reject it with `Objects.requireNonNull` or treat it
  as empty.

## Recursion

A recursive method calls itself on a smaller problem and stops at a **base case**. `sumFrom(minutes, index)` returns
0 when `index` reaches the end, otherwise `minutes[index]` plus the sum of the rest. Without the base case, or with
a step that doesn't shrink the problem, the calls never end.

Every call needs a new frame. When there is no room left on the thread's stack, the JVM throws `StackOverflowError`
(JLS 15.12.4.5). The stack size is set with `-Xss`, and the default depends on the platform; for example, the
`java` documentation lists 1024 KB on Linux/x64. In the worked example, summing 10,000,000 values by recursion
overflows, and a loop handles them easily. Use recursion when the data is shaped like a tree and shallow: nested
modules, JSON and directories. Use a loop for long, flat sequences.

## Common mistakes

- A forgotten `break` in a colon-style switch. Use arrow labels, or compile with `-Xlint:fallthrough`.
- Adding `default` to an enum switch expression "to be safe". It turns off the compile error you want when a
  constant is added.
- Expecting a method to replace the caller's array or `int` by assigning to its parameter.
- Overloads that differ only by `int` and `Integer`, or by an array and varargs.
- `Arrays.asList` on an `int[]`.
- Recursion over input whose depth is set by the user, with no limit. Use a loop or an explicit stack.

## Worked example

`StudyPlan.java` puts each idea into a method and prints what it does.

```java
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

public class StudyPlan {
    enum Status { NOT_STARTED, IN_PROGRESS, DONE }

    // 1. A switch expression over an enum. It covers every constant, so no default is needed.
    static String nextStep(Status status) {
        return switch (status) {
            case NOT_STARTED -> "start";
            case IN_PROGRESS -> "continue";
            case DONE -> "review";
        };
    }

    // 2. A switch expression on a String, with two labels on one case and a block that yields.
    static int minutesFor(String kind) {
        return switch (kind) {
            case "video", "reading" -> 10;
            case "lab" -> {
                int setup = 5;
                yield setup + 25;
            }
            default -> 0;
        };
    }

    // 3. An old-style switch statement. Without break, execution falls through to the next case.
    static List<String> unlocked(int level) {
        List<String> out = new ArrayList<>();
        switch (level) {
            case 3:
                out.add("projects");
            case 2:
                out.add("labs");
            case 1:
                out.add("lessons");
                break;
            default:
                out.add("none yet");
        }
        return out;
    }

    // 4. Nested loops with a labelled break: stop both loops at the first long day.
    static String firstLongDay(int[][] weeks, int limit) {
        String found = "none";
        search:
        for (int week = 0; week < weeks.length; week++) {
            for (int day = 0; day < weeks[week].length; day++) {
                if (weeks[week][day] > limit) {
                    found = "week " + (week + 1) + ", day " + (day + 1);
                    break search;
                }
            }
        }
        return found;
    }

    // 5. Java copies argument values. The array reference is copied, so the method can change the
    //    array's contents, but reassigning the parameter changes nothing for the caller.
    static void reset(int[] minutes, int count) {
        minutes[0] = 0;
        count = 0;
        minutes = new int[] {99};
    }

    // 6. Overloads: the compiler first tries without boxing or varargs, then with boxing, then varargs.
    static String pick(long x) { return "long"; }
    static String pick(Integer x) { return "Integer"; }
    static String pick(int... x) { return "int..."; }

    // 7. Varargs: the caller may pass any number of ints, or an int[]. Inside, minutes is an int[].
    static int total(int... minutes) {
        int sum = 0;
        for (int m : minutes) sum += m;
        return sum;
    }

    // 8. Recursion needs a base case. Each call adds a stack frame, so deep input can overflow the stack.
    static long sumFrom(int[] minutes, int index) {
        if (index == minutes.length) return 0;          // base case
        return minutes[index] + sumFrom(minutes, index + 1);
    }

    static long sumLoop(int[] minutes) {
        long sum = 0;
        for (int m : minutes) sum += m;
        return sum;
    }

    public static void main(String[] args) {
        System.out.println("1 next step: " + nextStep(Status.NOT_STARTED) + ", " + nextStep(Status.IN_PROGRESS)
                + ", " + nextStep(Status.DONE));
        System.out.println("2 minutes: video " + minutesFor("video") + ", lab " + minutesFor("lab")
                + ", quiz " + minutesFor("quiz"));
        System.out.println("3 unlocked at level 3: " + unlocked(3) + ", level 1: " + unlocked(1)
                + ", level 0: " + unlocked(0));

        int[][] weeks = { {30, 45, 20, 50}, {40, 35, 75, 90} };
        System.out.println("4 first day over 60 minutes: " + firstLongDay(weeks, 60)
                + "; over 100: " + firstLongDay(weeks, 100));

        int[] minutes = {25, 40, 15};
        int count = 3;
        reset(minutes, count);
        System.out.println("5 after reset: minutes = " + Arrays.toString(minutes) + ", count = " + count);

        System.out.println("6 pick(5): " + pick(5) + ", pick(Integer.valueOf(5)): " + pick(Integer.valueOf(5))
                + ", pick(): " + pick() + ", pick(5, 6): " + pick(5, 6));

        int[] week = {20, 30, 10};
        System.out.println("7 total(): " + total() + ", total(20, 30): " + total(20, 30)
                + ", total(week): " + total(week) + "; Arrays.asList(week).size(): " + Arrays.asList(week).size());

        int[] year = new int[10_000_000];
        Arrays.fill(year, 1);
        String recursive;
        try {
            recursive = String.valueOf(sumFrom(year, 0));
        } catch (StackOverflowError e) {
            recursive = "StackOverflowError";
        }
        System.out.println("8 sum of " + Arrays.toString(week) + ": " + sumFrom(week, 0) + "; 10,000,000 days: loop "
                + sumLoop(year) + ", recursion " + recursive);
    }
}
```

Output on JDK 25 (the same on JDK 21):

```text
1 next step: start, continue, review
2 minutes: video 10, lab 30, quiz 0
3 unlocked at level 3: [projects, labs, lessons], level 1: [lessons], level 0: [none yet]
4 first day over 60 minutes: week 2, day 3; over 100: none
5 after reset: minutes = [0, 40, 15], count = 3
6 pick(5): long, pick(Integer.valueOf(5)): Integer, pick(): int..., pick(5, 6): int...
7 total(): 0, total(20, 30): 50, total(week): 60; Arrays.asList(week).size(): 1
8 sum of [20, 30, 10]: 60; 10,000,000 days: loop 10000000, recursion StackOverflowError
```

What to notice:

- **Line 3:** level 3 falls through all three cases, and level 0 goes to `default`.
- **Line 4:** the labelled `break` stops both loops at the first value over 60, which is 75.
- **Line 5:** `minutes[0]` changed to 0, but `count` is still 3, and `minutes` was not replaced by `[99]`.
- **Line 6:** `pick(5)` prints `long`, not `Integer`.
- **Line 8:** the recursion overflows the stack, and the loop gives the right answer.

## Practice and self-review

1. Rewrite `unlocked` with arrow labels and no fall-through, keeping the same output.
2. Add a fourth `Status` constant without changing `nextStep`. What does javac print?
3. Add `pick(Object x)`. What does `pick(5)` print now, and in which phase was it chosen?
4. Rewrite `sumFrom` so it cannot overflow the stack.
5. The Practice room exercise for this lesson asks you to fix a points switch that is missing a `break`.

Self-review: can you explain, without running it, why `pick(5)` chooses `long`, and why `reset` leaves `count`
unchanged?

## References

- [Java Language Changes by release (JDK 25 docs): switch expressions in Java 14 (JEP 361; previews JEP 325 and 354), pattern matching for switch in 21 (JEP 441), primitive patterns preview in 25 (JEP 507)](https://docs.oracle.com/en/java/javase/25/language/java-language-changes-release.html)
- [JLS 25, chapter 14: 14.11 switch statement, 14.14.2 enhanced for, 14.15 break, 14.16 continue, 14.21 yield](https://docs.oracle.com/javase/specs/jls/se25/html/jls-14.html)
- [JLS 25, chapter 15: 15.12.2 overload resolution phases, 15.12.4.5 activation frames and StackOverflowError, 15.28 switch expressions](https://docs.oracle.com/javase/specs/jls/se25/html/jls-15.html)
- [MatchException (JDK 25 API, since 21)](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/lang/MatchException.html)
- [Arrays (JDK 25 API): asList, toString, fill](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/Arrays.html)
- [The javac command (JDK 25): -Xlint:fallthrough](https://docs.oracle.com/en/java/javase/25/docs/specs/man/javac.html)
- [The java command (JDK 25): -Xss thread stack size](https://docs.oracle.com/en/java/javase/25/docs/specs/man/java.html)
- [JLS 25, 8.4.1: Formal Parameters (a variable arity parameter must be last)](https://docs.oracle.com/javase/specs/jls/se25/html/jls-8.html#jls-8.4.1)
- [JLS 25, 4.5.1: Type Arguments (reference types or wildcards)](https://docs.oracle.com/javase/specs/jls/se25/html/jls-4.html#jls-4.5.1)
