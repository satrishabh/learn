**Baseline:** Java 21. **Prerequisites:** basic lambdas and `stream().map(...)`.

Stream questions test whether you understand laziness, the difference between operations, and when streams are
the wrong tool.

## Lambdas and functional interfaces

A lambda is an implementation of a **functional interface**: an interface with exactly one abstract method.
`@FunctionalInterface` asks the compiler to check that. The common ones are in `java.util.function`:

| Interface | Shape | Example |
|---|---|---|
| `Function<T, R>` | T → R | `String::length` |
| `Predicate<T>` | T → boolean | `s -> s.isBlank()` |
| `Supplier<T>` | () → T | `ArrayList::new` |
| `Consumer<T>` | T → void | `System.out::println` |
| `BiFunction<T, U, R>` | (T, U) → R | `Integer::sum` |
| `UnaryOperator<T>` | T → T | `String::trim` |

There are primitive versions (`IntFunction`, `ToIntFunction`, `IntPredicate`) that avoid boxing.

Lambdas can use local variables only if they are **effectively final**, because the lambda captures a copy of the
value. A method reference is a shorter lambda. It can name a static method (`Integer::parseInt`), a method of a
particular object (`System.out::println`), a method of any object of a type (`String::toUpperCase`), or a
constructor (`ArrayList::new`).

## How a stream runs

- **Intermediate operations** (`filter`, `map`, `flatMap`, `sorted`, `distinct`, `peek`) return a new stream and
  are **lazy**: nothing runs yet.
- A **terminal operation** (`collect`, `forEach`, `reduce`, `count`, `findFirst`, `toList`) starts the pipeline.
- Elements flow through the pipeline **one at a time**, not stage by stage. **Short-circuiting** operations
  (`findFirst`, `anyMatch`, `limit`) stop as soon as they have an answer.
- A stream can be consumed **only once**. Using it again throws `IllegalStateException`.
- `sorted` and `distinct` are stateful: `sorted` must see every element before it passes any on.

## Questions that come up

- **`map` or `flatMap`?** `map` turns each element into one value. `flatMap` turns each element into a stream and
  joins the streams, for example a list of orders into a stream of all their items.
- **`reduce` or `collect`?** `reduce` combines values into a single immutable result, like a sum. `collect`
  accumulates into a mutable container, like a list, a map or a `StringBuilder`.
- **`toList()` or `collect(Collectors.toList())`?** `Stream.toList()` (Java 16) returns an unmodifiable list.
  `Collectors.toList()` makes no promise about mutability; in practice you get an `ArrayList`.
- **`Collectors.toMap` with duplicate keys** throws `IllegalStateException`. Pass a merge function:
  `toMap(Order::customer, Order::amount, Integer::sum)`.
- **Parallel streams** run on the common `ForkJoinPool`. They can help with large, CPU-bound work with no shared
  state. They hurt with small inputs, blocking I/O (which starves the shared pool), shared mutable state, or
  order-dependent operations. Measure before using them.
- **Side effects:** `forEach` that adds to an outside list, or `peek` used for logic, makes the result depend on
  laziness and ordering. Collect instead. A sharp example: since Java 9, `count()` may skip the pipeline when it
  can compute the size from the source, so `List.of(1, 2, 3).stream().peek(System.out::println).count()` returns
  3 and prints nothing. Add a `filter` and the elements flow again. The `Stream.count` Javadoc allows this.

## `Optional`

`Optional` is a **return type** for "maybe no result". Don't use it for fields, method parameters or
collections; return an empty collection instead of `Optional<List<...>>`.

- `orElse(x)` always evaluates `x`, even when a value is present. `orElseGet(() -> x)` evaluates it only when the
  `Optional` is empty. Use `orElseGet` when the default is expensive.
- `get()` on an empty `Optional` throws `NoSuchElementException`. Prefer `map`, `orElse`, `orElseGet` or
  `orElseThrow`.

## Worked example

Save as `StreamsDemo.java`.

```java
import java.util.*;
import java.util.stream.*;

public class StreamsDemo {
    record Order(String customer, String status, int amount) {}

    public static void main(String[] args) {
        var orders = List.of(
                new Order("asha", "PAID", 120),
                new Order("ravi", "PAID", 80),
                new Order("asha", "REFUNDED", 40),
                new Order("meera", "PAID", 200),
                new Order("ravi", "PAID", 20));

        Map<String, Integer> paidByCustomer = orders.stream()
                .filter(o -> o.status().equals("PAID"))
                .collect(Collectors.groupingBy(Order::customer, TreeMap::new,
                        Collectors.summingInt(Order::amount)));
        System.out.println(paidByCustomer);

        var seen = new ArrayList<String>();
        Stream<String> lazy = orders.stream().map(Order::customer).peek(seen::add);
        System.out.println(seen.size());    // nothing has run yet
        String firstM = lazy.filter(c -> c.startsWith("m")).findFirst().orElse("none");
        System.out.println(firstM + " " + seen);

        try {
            orders.stream().collect(Collectors.toMap(Order::customer, Order::amount));
        } catch (IllegalStateException e) {
            System.out.println("duplicate key");
        }

        List<List<String>> tags = List.of(List.of("java", "jvm"), List.of("spring"));
        System.out.println(tags.stream().flatMap(List::stream).toList());

        Optional<Order> big = orders.stream().filter(o -> o.amount() > 500).findAny();
        System.out.println(big.map(Order::customer).orElseGet(() -> "no big orders"));
    }
}
```

Run `java StreamsDemo.java`. Expected output:

```text
{asha=120, meera=200, ravi=100}
0
meera [asha, ravi, asha, meera]
duplicate key
[java, jvm, spring]
no big orders
```

`peek` saw only four customers. `findFirst` stopped at `meera`, so the fifth order was never read.

## Practise it

**Practice:** From the same orders, produce each customer's paid total sorted by amount, highest first, as a
`List<String>` like `"meera: 200"`. Then write it again as a plain loop, and say which version you'd keep in a
code review, and why.

## References
- [`java.util.stream` package overview](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/stream/package-summary.html)
- [`Collectors`](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/stream/Collectors.html)
- [`Optional`](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/Optional.html)
