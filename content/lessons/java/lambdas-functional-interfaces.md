**Baseline:** Java 25; everything here behaves the same on Java 21, except the unnamed `_` parameter (Java 22).
**Prerequisites:** "Generics: type parameters, bounds, wildcards and erasure" and "Collections: choosing List, Set,
Map and Deque, equality and immutability".

## What you will learn

- What a lambda expression is, and how Java decides its type from the place it appears (target typing).
- Functional interfaces: the single-abstract-method rule and `@FunctionalInterface`.
- The core interfaces of `java.util.function`: `Predicate`, `Function`, `Supplier`, `Consumer`, `UnaryOperator`,
  `BinaryOperator`, and the primitive versions such as `IntPredicate`.
- The four kinds of method reference.
- Composing behaviour: `andThen`, `compose`, `and`, `negate`, `Predicate.not` and comparator chains.
- Capturing variables (the effectively final rule), what `this` means inside a lambda, and checked exceptions.

Lambdas arrived in Java 8. Oracle's Java SE 8 notes say they "enable you to encapsulate a single unit of behavior and
pass it to other code". Every stream pipeline and every `Comparator.comparing` call is built from
them. Interviews ask "what is a functional interface?", "why must captured variables be effectively final?" and "what
is the difference between a lambda and an anonymous class?".

## From anonymous class to lambda to method reference

The same comparator, three ways (line 1 of the worked example shows they sort identically):

```java
Comparator<Course> anonymous = new Comparator<>() {
    @Override public int compare(Course a, Course b) { return Integer.compare(a.minutes(), b.minutes()); }
};
Comparator<Course> lambda = (a, b) -> Integer.compare(a.minutes(), b.minutes());
Comparator<Course> reference = Comparator.comparingInt(Course::minutes);
```

A lambda is `parameters -> body`. The body is an expression, or a block in braces with `return`. Parameter types
are usually left out; since Java 11 they can be written as `var` (JEP 323).

**Target typing.** A lambda has no type of its own. It is allowed only where the context provides a **functional
interface** type: an assignment, a method argument or a cast (JLS 15.27.3). The compiler matches the lambda against
that interface's single abstract method:

```mermaid
flowchart LR
    accTitle: How the compiler types a lambda
    accDescr: The lambda (a, b) -> Integer.compare(a.minutes(), b.minutes()) is assigned to a variable of type Comparator of Course. Comparator's single abstract method is int compare(T, T). So a and b are Course, and the body must produce an int.
    L["(a, b) -> Integer.compare(a.minutes(), b.minutes())"] --> T["target type: Comparator#lt;Course#gt;"]
    T --> M["its one abstract method: int compare(Course, Course)"]
    M --> R["a and b are Course; the body must give an int"]
```

## Functional interfaces

The JLS defines a functional interface as one that "is not declared sealed and has just one abstract method (aside
from the methods of Object)" (9.8). Default and static methods don't count, so `Comparator`, with many default
methods and one abstract `compare`, qualifies.

Put `@FunctionalInterface` on your own: the compiler then reports an error if someone adds a second abstract method
(JLS 9.6.4.9):

```text
TwoMethods.java:1: error: Unexpected @FunctionalInterface annotation
@FunctionalInterface
^
  Grader is not a functional interface
    multiple non-overriding abstract methods found in interface Grader
1 error
```

Before writing your own, check `java.util.function`. The JDK 25 package summary says its interfaces "provide target
types for lambda expressions and method references":

| Interface | Method | Use it for |
|---|---|---|
| `Predicate<T>` | `boolean test(T)` | a yes/no question: "is this course short?" |
| `Function<T, R>` | `R apply(T)` | turning one thing into another: a course into its title |
| `Supplier<T>` | `T get()` | making or fetching a value on demand |
| `Consumer<T>` | `void accept(T)` | doing something with a value: printing, saving |
| `UnaryOperator<T>` | `T apply(T)` | a `Function` whose input and output types match |
| `BinaryOperator<T>` | `T apply(T, T)` | combining two values of one type: `Integer::sum` |
| `BiFunction<T, U, R>` | `R apply(T, U)` | a function of two arguments |
| `IntPredicate`, `ToIntFunction<T>`, ... | `test(int)`, `applyAsInt(T)` | the same jobs on primitives, without boxing |

## Method references

A method reference is a lambda that only calls one existing method. Oracle's tutorial lists four kinds:

| Kind | Example | Equivalent lambda |
|---|---|---|
| Static method | `Integer::parseInt` | `s -> Integer.parseInt(s)` |
| Instance method of a particular object | `prefix::concat` | `s -> prefix.concat(s)` |
| Instance method of an arbitrary object of a type | `String::strip` | `s -> s.strip()` |
| Constructor | `StringBuilder::new` | `s -> new StringBuilder(s)` |

The third kind trips people up: the object the method runs on is the lambda's **first parameter**. That is why
`Course::title` works as a `Function<Course, String>`. Line 3 of the worked example uses all four.

## Composing behaviour

The functional interfaces have default methods that build new functions from old ones:

- `f.andThen(g)` runs `f`, then `g` on the result. `f.compose(g)` runs `g` first, then `f`. Line 4 shows the
  difference: the same two functions give `Java generics-deep-dive` one way and `java-generics-deep-dive` the other.
- `p.and(q)`, `p.or(q)` and `p.negate()` combine predicates. `Predicate.not(p)` (since Java 11) negates a method
  reference, as in `Predicate.not(String::isBlank)`.
- `Comparator.comparingInt(Course::minutes).thenComparing(Course::title).reversed()` builds a sort order. Note that
  `reversed()` at the end reverses the whole chain, tie-breaker included.
- `Function.identity()` is the function that returns its input.

## Capturing variables

A lambda can use local variables from the method around it, but only if they are final or **effectively final**:
assigned once and never changed. JLS 15.27.2: any local variable used but not declared in a lambda "must either be
final or effectively final". The JLS gives the reason: capturing variables that keep changing "would likely
introduce concurrency problems". So counting inside `forEach` does not compile:

```text
Capture.java:6: error: local variables referenced from a lambda expression must be final or effectively final
        minutes.forEach(m -> { if (m <= 30) count++; });
                                            ^
1 error
```

Use a plain loop, or a stream that returns the count (the streams lesson). Two details from line 5 of the worked
example:

- The variable of an enhanced `for` loop is a new variable on each iteration, so lambdas can capture it.
- The `i` of a classic `for` loop changes, so copy it into a local (`int index = i;`) first.

**`this` in a lambda** means the enclosing object. The JLS says that, unlike in anonymous classes, the meaning of
names and of `this` and `super` in a lambda body is "the same as in the surrounding context" (15.27.2). Line 6 shows
a lambda reading the outer object's `name` and an anonymous class reading its own.

## Checked exceptions

`Function.apply` declares no checked exceptions, so a lambda body that throws one doesn't compile:

```text
Checked.java:9: error: unreported exception IOException; must be caught or declared to be thrown
        return p -> Files.readString(p);
                                    ^
1 error
```

Two ways out: catch it inside the lambda, or declare your own functional interface whose method `throws` it and
adapt it at the edge. The worked example's `Loader` interface does the second, wrapping the `IOException` in an
`UncheckedIOException` and keeping it as the cause (line 7).

## Unnamed lambda parameters (since Java 22, JEP 456)

When a lambda must accept a parameter it doesn't use, name it `_`:

```java
BiFunction<String, Integer, String> label = (title, _) -> title.toUpperCase();
```

It was a preview feature in Java 21 (JEP 443) and became final in Java 22. JDK 21 rejects it unless preview
features are enabled:

```text
Unnamed.java:5: error: unnamed variables are a preview feature and are disabled by default.
        BiFunction<String, Integer, String> label = (title, _) -> title.toUpperCase();
                                                            ^
  (use --enable-preview to enable unnamed variables)
1 error
```

## Common mistakes

- Writing a new functional interface when `java.util.function` already has one.
- Long lambdas: past two or three lines, move the body into a named method and use a method reference.
- Changing outside state from a lambda instead of returning a result.
- Using `Function<Integer, Integer>` in hot loops where `IntUnaryOperator` avoids boxing.
- Confusing `andThen` and `compose`, or putting `reversed()` in the wrong place in a comparator chain.
- Swallowing checked exceptions inside lambdas with an empty `catch`.

## Worked example

`Lambdas.java` writes one comparator three ways, uses the core interfaces and all four method reference kinds,
composes functions, predicates and comparators, captures variables, compares `this` in a lambda and an anonymous
class, adapts a checked exception, and uses a primitive specialization.

```java
import java.io.IOException;
import java.io.UncheckedIOException;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.function.BinaryOperator;
import java.util.function.Consumer;
import java.util.function.Function;
import java.util.function.IntPredicate;
import java.util.function.Predicate;
import java.util.function.Supplier;
import java.util.function.UnaryOperator;

public class Lambdas {
    record Course(String title, int minutes, boolean free) {}

    // A functional interface of our own: one abstract method, which may throw a checked exception.
    @FunctionalInterface
    interface Loader<T, R> {
        R load(T input) throws IOException;
    }

    // Adapts a Loader to a Function, wrapping the checked exception in an unchecked one.
    static <T, R> Function<T, R> unchecked(Loader<T, R> loader) {
        return input -> {
            try {
                return loader.load(input);
            } catch (IOException e) {
                throw new UncheckedIOException(e);
            }
        };
    }

    static String readLesson(String slug) throws IOException {
        if (slug.isBlank()) throw new IOException("no lesson file for an empty slug");
        return "# " + slug;
    }

    String name = "outer object";

    void whoIsThis() {
        Runnable lambda = () -> System.out.println("6 in a lambda, this.name = " + this.name);
        Runnable anonymous = new Runnable() {
            String name = "anonymous object";
            @Override public void run() { System.out.println("  in an anonymous class, this.name = " + this.name); }
        };
        lambda.run();
        anonymous.run();
    }

    public static void main(String[] args) {
        List<Course> courses = List.of(new Course("Streams", 40, false), new Course("Records", 25, true),
                new Course("Generics", 55, false), new Course("Lambdas", 25, false));

        // 1 The same comparator three ways.
        Comparator<Course> anonymous = new Comparator<>() {
            @Override public int compare(Course a, Course b) { return Integer.compare(a.minutes(), b.minutes()); }
        };
        Comparator<Course> lambda = (a, b) -> Integer.compare(a.minutes(), b.minutes());
        Comparator<Course> reference = Comparator.comparingInt(Course::minutes);
        System.out.println("1 shortest: " + titles(courses, anonymous) + " " + titles(courses, lambda) + " " + titles(courses, reference));

        // 2 The core interfaces of java.util.function.
        Predicate<Course> isShort = c -> c.minutes() <= 30;
        Function<Course, String> title = Course::title;
        Supplier<List<String>> newList = ArrayList::new;
        UnaryOperator<String> shout = s -> s.toUpperCase();
        BinaryOperator<Integer> add = Integer::sum;
        List<String> picked = newList.get();
        Consumer<String> collect = picked::add;
        for (Course c : courses) if (isShort.test(c)) collect.accept(shout.apply(title.apply(c)));
        int total = 0;
        for (Course c : courses) total = add.apply(total, c.minutes());
        System.out.println("2 short courses " + picked + ", total minutes " + total);

        // 3 The four kinds of method reference.
        Function<String, Integer> staticRef = Integer::parseInt;              // static method
        String prefix = "lesson-";
        Function<String, String> boundRef = prefix::concat;                   // method of a particular object
        Function<String, String> unboundRef = String::strip;                  // method of the argument itself
        Function<String, StringBuilder> constructorRef = StringBuilder::new;  // constructor
        System.out.println("3 " + staticRef.apply("42") + " | " + boundRef.apply("7") + " | [" + unboundRef.apply("  java  ")
                + "] | " + constructorRef.apply("draft").append("!"));

        // 4 Composition: the order matters.
        Function<String, String> trim = String::strip;
        Function<String, String> slug = s -> s.toLowerCase().replace(' ', '-');
        Function<String, String> withPrefix = s -> "Java " + s;
        System.out.println("4 andThen: " + trim.andThen(slug).andThen(withPrefix).apply("  Generics Deep Dive ")
                + " | compose: " + slug.compose(withPrefix).apply("Generics Deep Dive"));
        System.out.println("  (compose runs withPrefix first, then slug)");
        Predicate<Course> isFree = Course::free;
        List<String> shortAndPaid = new ArrayList<>();
        for (Course c : courses) if (isShort.and(Predicate.not(isFree)).test(c)) shortAndPaid.add(c.title());
        Comparator<Course> byMinutesThenTitle = Comparator.comparingInt(Course::minutes).thenComparing(Course::title).reversed();
        System.out.println("  short and paid " + shortAndPaid + ", longest first " + titles(courses, byMinutesThenTitle));

        // 5 Capturing variables: each enhanced-for iteration has its own variable.
        List<Runnable> printers = new ArrayList<>();
        for (Course c : courses) printers.add(() -> System.out.print(c.title().charAt(0)));
        for (int i = 0; i < courses.size(); i++) {
            int index = i;                                    // a classic for variable changes, so copy it
            printers.add(() -> System.out.print(index));
        }
        System.out.print("5 ");
        printers.forEach(Runnable::run);
        System.out.println();

        new Lambdas().whoIsThis();

        // 7 Checked exceptions: Function.apply declares none, so adapt the lambda.
        Function<String, String> load = unchecked(Lambdas::readLesson);
        System.out.println("7 " + load.apply("generics"));
        try {
            load.apply(" ");
        } catch (UncheckedIOException e) {
            System.out.println("  UncheckedIOException, cause: " + e.getCause().getMessage());
        }

        // 8 Primitive specializations avoid boxing.
        IntPredicate even = n -> n % 2 == 0;
        int evens = 0;
        for (int n = 1; n <= 10; n++) if (even.test(n)) evens++;
        System.out.println("8 even numbers from 1 to 10: " + evens);
    }

    static List<String> titles(List<Course> courses, Comparator<Course> order) {
        List<Course> sorted = new ArrayList<>(courses);
        sorted.sort(order);
        List<String> out = new ArrayList<>();
        for (Course c : sorted) out.add(c.title());
        return out;
    }
}
```

Output on JDK 25 (the same on JDK 21):

```text
1 shortest: [Records, Lambdas, Streams, Generics] [Records, Lambdas, Streams, Generics] [Records, Lambdas, Streams, Generics]
2 short courses [RECORDS, LAMBDAS], total minutes 145
3 42 | lesson-7 | [java] | draft!
4 andThen: Java generics-deep-dive | compose: java-generics-deep-dive
  (compose runs withPrefix first, then slug)
  short and paid [Lambdas], longest first [Generics, Streams, Records, Lambdas]
5 SRGL0123
6 in a lambda, this.name = outer object
  in an anonymous class, this.name = anonymous object
7 # generics
  UncheckedIOException, cause: no lesson file for an empty slug
8 even numbers from 1 to 10: 5
```

What to notice:

- **Line 1:** three spellings, one ordering.
- **Line 2:** `Supplier`, `Predicate`, `Function`, `UnaryOperator`, `Consumer` and `BinaryOperator` working together.
- **Line 4:** `andThen` and `compose` with the same two functions give different strings.
- **Line 5:** `SRGL` from the enhanced-for variables, `0123` from the copied loop index.
- **Line 6:** `this` in the lambda is the outer object.
- **Line 7:** the `IOException` survives as the cause of the unchecked exception.

## Practice and self-review

1. Rewrite `isShort.and(Predicate.not(isFree))` using `negate()`. Which reads better?
2. Move `reversed()` so that only the minutes are reversed and titles stay A to Z. What changes in line 4?
3. Write `Function<Course, String> label` with `andThen` so that it prints `RECORDS (25 min)`.
4. The Practice room exercise for this lesson asks you to build a course filter from optional choices.

Self-review: can you explain why `count++` inside a lambda doesn't compile, and give two ways to count instead?

## References

- [Java SE 8 language enhancements: lambda expressions and method references](https://docs.oracle.com/javase/8/docs/technotes/guides/language/enhancements.html)
- [JLS 25, chapter 15: 15.13 method references, 15.27.2 lambda body (effectively final, this), 15.27.3 type of a lambda](https://docs.oracle.com/javase/specs/jls/se25/html/jls-15.html)
- [JLS 25, chapter 9: 9.6.4.9 @FunctionalInterface, 9.8 functional interfaces](https://docs.oracle.com/javase/specs/jls/se25/html/jls-9.html)
- [java.util.function (JDK 25 API)](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/function/package-summary.html)
- [Function (JDK 25 API): andThen, compose, identity](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/function/Function.html)
- [Predicate (JDK 25 API): and, or, negate, not (since 11)](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/function/Predicate.html)
- [Comparator (JDK 25 API): comparing, thenComparing, reversed](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/Comparator.html)
- [FunctionalInterface (JDK 25 API)](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/lang/FunctionalInterface.html)
- [The Java Tutorials: method references](https://docs.oracle.com/javase/tutorial/java/javaOO/methodreferences.html)
- [Java language changes by release (JDK 25 docs): JEP 443 and JEP 456 unnamed variables](https://docs.oracle.com/en/java/javase/25/language/java-language-changes-release.html)
