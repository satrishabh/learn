**Baseline:** Java 8 (JEP 126, March 2014) for the interfaces, Java 11 for `Predicate.not`. The example runs on Java 21. **Prerequisites:** the Java Interviews track, step 7 (lambdas, streams and `Optional`), which introduces the common interfaces in one table.

Almost every Java interview has a question on `Predicate`, `Function` and `Consumer`. The easy version is "what does it take and return". The harder versions ask about composition, primitive specialisations, checked exceptions and what a lambda captures.

## The package in one table

`java.util.function` holds 43 interfaces. You only need to learn the shapes, because the rest are variations.

| Interface | Abstract method | Shape | Useful extras |
|---|---|---|---|
| `Predicate<T>` | `boolean test(T)` | T → boolean | `and`, `or`, `negate`; static `isEqual`, `not` (11) |
| `Function<T, R>` | `R apply(T)` | T → R | `andThen`, `compose`; static `identity` |
| `Consumer<T>` | `void accept(T)` | T → nothing | `andThen` |
| `Supplier<T>` | `T get()` | nothing → T | none |
| `BiFunction<T, U, R>` | `R apply(T, U)` | (T, U) → R | `andThen` (no `compose`) |
| `BiPredicate<T, U>`, `BiConsumer<T, U>` | `test`, `accept` | two inputs | `and`/`or`/`negate`; `andThen` |
| `UnaryOperator<T>` | extends `Function<T, T>` | T → T | static `identity` |
| `BinaryOperator<T>` | extends `BiFunction<T, T, T>` | (T, T) → T | static `minBy`, `maxBy` |

**Primitive specialisations** avoid boxing. They exist for `int`, `long` and `double` only (plus `BooleanSupplier`):

- `IntPredicate`, `IntFunction<R>` (int → R), `ToIntFunction<T>` (T → int), `IntToLongFunction`;
- `IntUnaryOperator`, `IntBinaryOperator`, `IntSupplier`, `IntConsumer`;
- `ObjIntConsumer<T>` and `ToIntBiFunction<T, U>`, and the same for `Long` and `Double`.

There is no `CharPredicate` or `FloatFunction`. A `char` widens to `int`, so `IntPredicate` covers it.

## Composition

- `f.andThen(g)` means "f, then g": `x -> g(f(x))`. `f.compose(g)` means "g first": `x -> f(g(x))`.
- `p.and(q)` and `p.or(q)` **short-circuit**: if `p` already decides the answer, `q` is not called.
- `Predicate.not(String::isBlank)` (Java 11) exists because you can't call `.negate()` on a method reference without a cast.
- `Function.identity()` is `t -> t`, handy in `Collectors.toMap(Function.identity(), ...)`.

## What a lambda captures

A lambda can read a local variable only if it is **effectively final** (JLS 4.12.4): never reassigned after it is initialised. The lambda captures the **value**, and might run later on another thread, so allowing reassignment would make the copy and the variable disagree. Fields are different: the lambda captures `this`, so it can read and write instance fields, which is exactly how shared mutable state sneaks into "functional" code.

Three more differences from an anonymous class:
- In a lambda, `this` means the enclosing instance. In an anonymous class, it means the anonymous object.
- A lambda body can't declare a local variable with the same name as one in the enclosing method.
- javac usually compiles a lambda body to a private synthetic method plus an `invokedynamic` call site, not to a separate `.class` file. The JLS doesn't promise whether evaluating a lambda creates a new object each time, so never compare lambdas with `==`.

## Starter questions

**Q: What is a functional interface?**
An interface with exactly one abstract method, so a lambda or method reference can implement it. Default and static methods don't count, and neither do abstract methods that match public `Object` methods, which is why `Comparator` declaring `equals` is still functional. `Runnable` and `Callable` were functional interfaces long before Java 8 gave them the name.

**Q: What does `@FunctionalInterface` do?**
It asks the compiler to fail if the interface doesn't have exactly one abstract method. It's optional: any interface with one abstract method works with lambdas. Its value is protecting the contract when someone later adds a second abstract method.

**Q: What are `Predicate`, `Function`, `Consumer` and `Supplier`?**
`Predicate<T>` tests a value and returns `boolean`. `Function<T, R>` turns a T into an R. `Consumer<T>` takes a value and returns nothing, so it exists for side effects. `Supplier<T>` takes nothing and returns a value, often to delay or repeat creation, as in `orElseGet(Supplier)`.

**Q: What is the difference between `UnaryOperator<T>` and `Function<T, T>`?**
`UnaryOperator<T>` extends `Function<T, T>` and adds nothing but a static `identity()`. It documents intent and shortens signatures, such as `List.replaceAll(UnaryOperator<E>)`.

## Beginner questions

**Q: What does `plusOne.andThen(twice).apply(5)` return, compared with `plusOne.compose(twice).apply(5)`?**
12 and 11. `andThen` runs `plusOne` first (6, then 12). `compose` runs `twice` first (10, then 11). Read `andThen` left to right, and `compose` like mathematical composition, right to left.

**Q: Why use `IntPredicate` instead of `Predicate<Integer>`?**
`Predicate<Integer>` boxes every `int` into an `Integer`, which allocates (outside the small cache) and can unbox a `null` into a `NullPointerException`. `IntStream.filter` takes an `IntPredicate`, so the whole pipeline stays on primitives.

**Q: Why won't this compile: `int count = 0; list.forEach(x -> count++);`?**
`count` is reassigned, so it isn't effectively final. The fix is not an `int[]` or `AtomicInteger` hack but a terminal operation that returns the answer: `list.size()`, or `stream().filter(...).count()`.

**Q: Name the four kinds of method reference.**
Static (`Integer::parseInt`), bound instance on a particular object (`log::add`), unbound instance where the first argument is the receiver (`String::length`), and constructor (`ArrayList::new`).

## Intermediate questions

**Q: How do you call a method that throws a checked exception inside `map`?**
None of the `java.util.function` interfaces declares checked exceptions, so `map(this::parse)` doesn't compile if `parse` throws `IOException`. The options are: catch inside the lambda; wrap in an unchecked exception that keeps the cause, such as `UncheckedIOException`; or declare your own `ThrowingFunction` and an adapter, as in the example. Never swallow the exception, and keep the original as the cause.

**Q: `executor.submit(() -> { Thread.sleep(10); return 1; })` compiles, but `submit(() -> { Thread.sleep(10); })` doesn't. Why?**
`submit` is overloaded for `Runnable` and `Callable<T>`. The first lambda returns a value, so it can only be a `Callable`, whose `call()` declares `throws Exception`. The second is void-compatible, so it's a `Runnable`, whose `run()` can't throw the checked `InterruptedException`.

**Q: How do `and` and `or` behave if the second predicate has side effects?**
They short-circuit, like `&&` and `||`. In `notNull.and(expensiveCheck)`, `expensiveCheck` runs only for non-null values. That is a feature for ordering checks, and a bug if you relied on the side effect.

**Q: When would you write your own functional interface instead of using `Function`?**
When the name carries meaning (`PriceRule` reads better than `Function<Order, BigDecimal>` in a domain API), when you need checked exceptions, or when you need more than two inputs without inventing a `TriFunction` that callers have to learn. Mark it `@FunctionalInterface`.

## Final-round questions

**Q: A teammate builds validation from fifty composed `Predicate`s. What do you review?**
Error reporting first: a composed predicate returns one `boolean`, so the caller can't tell which rule failed. A list of named rules that each return a result is easier to debug. Then order: put cheap and selective checks first, because `and` short-circuits. Then side effects: predicates should be pure, because streams may call them in any order, or several times.

**Q: Are lambdas slower than anonymous classes?**
Usually no. The first evaluation of a lambda bootstraps its call site through `LambdaMetafactory`, which costs a little at start-up, and after that the JIT inlines lambdas as well as ordinary calls. What hurts is boxing in generic interfaces and capturing large objects. Measure with JMH rather than guessing.

**Q: Why does `Supplier<List<String>> fresh = ArrayList::new` return a new list on every `get()`, while `Supplier<List<String>> one = () -> shared` does not?**
A constructor reference calls `new` each time `get()` runs. The second lambda captured a reference to one existing list and returns it every time. This is the difference between a factory and a cached value, and it matters for things like `Collectors.toCollection(TreeSet::new)`, which needs a fresh container per call.

## Worked example

Save as `FunctionalDemo.java`.

```java
import java.util.*;
import java.util.function.*;
import java.util.stream.*;

public class FunctionalDemo {
    @FunctionalInterface
    interface ThrowingFunction<T, R> {
        R apply(T t) throws Exception;

        // Adapts a lambda that throws a checked exception to a plain Function.
        static <T, R> Function<T, R> unchecked(ThrowingFunction<T, R> f) {
            return t -> {
                try {
                    return f.apply(t);
                } catch (RuntimeException e) {
                    throw e;
                } catch (Exception e) {
                    throw new IllegalStateException("failed on " + t, e);
                }
            };
        }
    }

    static int parsePort(String s) throws Exception {
        if (!s.chars().allMatch(Character::isDigit)) throw new Exception("not a number: " + s);
        return Integer.parseInt(s);
    }

    public static void main(String[] args) {
        Predicate<String> notBlank = Predicate.not(String::isBlank);
        Predicate<String> shortWord = s -> s.length() <= 4;
        List<String> words = List.of("java", " ", "lambda", "jvm", "");
        System.out.println(words.stream().filter(notBlank.and(shortWord)).toList());
        System.out.println(words.stream().filter(shortWord.negate().or(String::isEmpty)).toList());

        Function<Integer, Integer> plusOne = x -> x + 1;
        Function<Integer, Integer> twice = x -> x * 2;
        System.out.println(plusOne.andThen(twice).apply(5) + " " + plusOne.compose(twice).apply(5));

        BiFunction<Integer, Integer, Integer> add = Integer::sum;
        System.out.println(add.andThen(twice).apply(3, 4));

        BinaryOperator<String> shorter = BinaryOperator.minBy(Comparator.comparingInt(String::length));
        System.out.println(shorter.apply("stream", "map"));

        Supplier<List<String>> fresh = ArrayList::new;
        System.out.println(fresh.get() != fresh.get());

        List<String> log = new ArrayList<>();
        Consumer<String> audit = log::add;
        audit.andThen(s -> log.add(s.toUpperCase())).accept("ok");
        System.out.println(log);

        ToIntFunction<String> length = String::length;
        IntPredicate even = n -> n % 2 == 0;
        System.out.println(words.stream().mapToInt(length).filter(even).sum());

        System.out.println(Stream.of("8080", "443").map(ThrowingFunction.unchecked(FunctionalDemo::parsePort)).toList());
        try {
            Stream.of("80", "http").map(ThrowingFunction.unchecked(FunctionalDemo::parsePort)).toList();
        } catch (IllegalStateException e) {
            System.out.println(e.getMessage() + " <- " + e.getCause().getMessage());
        }

        int base = 10;              // effectively final: never reassigned
        IntUnaryOperator addBase = n -> n + base;
        System.out.println(addBase.applyAsInt(5));
    }
}
```

Run `java FunctionalDemo.java`. Expected output:

```text
[java, jvm]
[lambda, ]
12 11
14
map
true
[ok, OK]
10
[8080, 443]
failed on http <- not a number: http
15
```

The second line holds `lambda` and the empty string. The blank `" "` is short, so `shortWord.negate()` rejects it, and it isn't empty. The sum of even lengths is 4 + 6 + 0 = 10.

## Practise it

**Practice:** Write a `Validator<T>` functional interface that returns a list of error messages instead of a `boolean`, with a default `and` method that combines two validators and keeps both sets of errors. Use it to validate a `record Signup(String email, int age)`, then explain in one minute why you didn't just compose `Predicate`s.

## References
- [`java.util.function` package (Java SE 21)](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/function/package-summary.html)
- [JEP 126: Lambda Expressions and Virtual Extension Methods](https://openjdk.org/jeps/126)
- [Java Language Specification, 15.27: lambda expressions](https://docs.oracle.com/javase/specs/jls/se21/html/jls-15.html#jls-15.27)
- [Java Language Specification, 9.8: functional interfaces](https://docs.oracle.com/javase/specs/jls/se21/html/jls-9.html#jls-9.8)
