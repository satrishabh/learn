**Baseline:** Java 21. **Prerequisites:** "Collections: choosing List, Set, Map and Deque, equality and immutability" and "OOP, generics and concurrent work".

## What you will learn
This lab builds the book catalogue for the full-stack track. You will choose collections by the operations the
catalogue needs, define orderings that handle ties, reject duplicates instead of losing data, and make a
reservation safe when many requests arrive at once.

## Start from the operations
Write down what the code must do before you pick a type. For the catalogue:

| Operation | Contract | Choice |
|---|---|---|
| Find a book by ID | key lookup, IDs unique | `Map<String, Book>` |
| List books as they were loaded | stable order | `LinkedHashMap` |
| Show authors alphabetically | sorted keys | `TreeMap` |
| Track which books are reserved, under concurrency | atomic per-key updates | `ConcurrentHashMap` |

`HashMap` defines no iteration order, so output built from one can change between runs or JDK versions. When
order is part of the result, choose a collection that defines it. Java 21 adds **sequenced collections**: lists,
deques, `LinkedHashSet` and sorted sets gain `getFirst()`, `getLast()` and `reversed()`, and `LinkedHashMap` and
sorted maps gain `firstEntry()`, `lastEntry()` and `reversed()`.

Keys must not change while they are in a map. A record makes a good key because `equals` and `hashCode` come from
its components, as long as those components are immutable too.

## Orderings and ties
`Comparable` gives a type one **natural order**, as `String` and `Integer` have. A `Comparator` defines an order
for one use: `Comparator.comparingInt(Book::year).reversed().thenComparing(Book::id)` sorts newest first and
breaks ties by ID. Without a tie-breaker, books from the same year come out in whatever order they went in, and a
paginated list can show a book on two pages.

A `TreeMap` or `TreeSet` uses the comparator **instead of** `equals`. If the comparator looks only at the author, a
`TreeSet<Book>` treats two books by the same author as duplicates and silently keeps one.

## Collectors decide the result's shape
`Collectors.toMap(Book::id, b -> b)` throws `IllegalStateException` on a duplicate key. That is better than
silently keeping one book, but the message is generic. Pass a merge function that throws your own error, and a
map supplier such as `LinkedHashMap::new` to fix the order. `toMap` also throws `NullPointerException` for a null
value.

`groupingBy(classifier, mapFactory, downstream)` chooses the map type and what each group holds. With
`mapping(Book::title, toList())`, each group keeps the stream's encounter order, so sort *before* grouping.

Keep lambdas free of side effects. Adding to an outside `ArrayList` from `forEach` breaks as soon as someone makes
the stream parallel.

## Concurrency: atomic per key, not per method
`ConcurrentHashMap` makes each method call thread-safe. A sequence of calls is still a race:

```java
if (!reservedBy.containsKey(id)) {   // two threads can both see "not reserved"...
    reservedBy.put(id, user);        // ...and both "win"
}
```

Use a single method that checks and updates atomically: `putIfAbsent`, `computeIfAbsent`, `compute` or
`replace(key, expected, newValue)`. Keep the function you pass to `compute` short, and never do I/O in it,
because it runs while that part of the map is locked. A rule that spans two keys, such as "at most three
reservations per user", needs a lock or a database transaction.

Two more tools, with their costs:
- `CopyOnWriteArrayList` copies the whole array on every write. Reads are cheap and iteration never throws
  `ConcurrentModificationException`. That suits a listener list that rarely changes, not a busy write path.
- **Parallel streams** split work across the common fork-join pool. They help only for large, CPU-bound work on
  sources that split cheaply, such as `ArrayList` or arrays. They hurt for small inputs, blocking I/O and
  order-dependent steps such as `findFirst`. Measure with JMH before and after.

## Worked example
Save as `CatalogueLab.java`.

```java
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.stream.Collectors;

public class CatalogueLab {
    record Book(String id, String title, String author, int year, boolean available) {}

    /** Index books by ID, in input order; a duplicate ID is a data error, not something to overwrite. */
    static Map<String, Book> index(List<Book> books) {
        return books.stream().collect(Collectors.toMap(
                Book::id,
                book -> book,
                (first, second) -> { throw new IllegalArgumentException("duplicate book id " + first.id()); },
                LinkedHashMap::new));
    }

    /** Available titles per author: authors sorted, titles newest first, ties broken by ID. */
    static Map<String, List<String>> availableByAuthor(Map<String, Book> catalogue) {
        Comparator<Book> newestFirst = Comparator.comparingInt(Book::year).reversed()
                .thenComparing(Book::id);
        return catalogue.values().stream()
                .filter(Book::available)
                .sorted(newestFirst)
                .collect(Collectors.groupingBy(Book::author, TreeMap::new,
                        Collectors.mapping(Book::title, Collectors.toList())));
    }

    /** One map call does the check and the update atomically. */
    static boolean reserve(ConcurrentHashMap<String, String> reservedBy, String bookId, String user) {
        return reservedBy.putIfAbsent(bookId, user) == null;
    }

    public static void main(String[] args) throws Exception {
        List<Book> books = List.of(
                new Book("b1", "Effective Java", "Bloch", 2018, true),
                new Book("b2", "Java Concurrency in Practice", "Goetz", 2006, true),
                new Book("b3", "Clean Code", "Martin", 2008, false),
                new Book("b4", "Clean Architecture", "Martin", 2017, true),
                new Book("b5", "The Clean Coder", "Martin", 2011, true),
                new Book("b6", "Clean Craftsmanship", "Martin", 2011, true));

        Map<String, Book> catalogue = index(books);
        System.out.println("ids in input order: " + catalogue.keySet());
        System.out.println("by author: " + availableByAuthor(catalogue));
        System.out.println("empty input: " + availableByAuthor(index(List.of())));

        var withDuplicate = new ArrayList<>(books);
        withDuplicate.add(new Book("b2", "Copy", "Nobody", 2020, true));
        try {
            index(withDuplicate);
        } catch (IllegalArgumentException e) {
            System.out.println("rejected: " + e.getMessage());
        }

        var reservedBy = new ConcurrentHashMap<String, String>();
        List<Future<Boolean>> attempts = new ArrayList<>();
        try (var executor = Executors.newVirtualThreadPerTaskExecutor()) {
            for (int i = 0; i < 1_000; i++) {
                String user = "user-" + i;
                attempts.add(executor.submit(() -> reserve(reservedBy, "b2", user)));
            }
        }
        long winners = 0;
        for (Future<Boolean> attempt : attempts) {
            if (attempt.get()) winners++;
        }
        System.out.println("1000 concurrent reservations of b2, winners: " + winners);
    }
}
```

Compile with `javac --release 21 CatalogueLab.java`, then run `java CatalogueLab`. Expected output:

```text
ids in input order: [b1, b2, b3, b4, b5, b6]
by author: {Bloch=[Effective Java], Goetz=[Java Concurrency in Practice], Martin=[Clean Architecture, The Clean Coder, Clean Craftsmanship]}
empty input: {}
rejected: duplicate book id b2
1000 concurrent reservations of b2, winners: 1
```

`b5` and `b6` share the year 2011, so the ID tie-breaker puts *The Clean Coder* first. `b3` is not available, so
it is filtered out. Of 1,000 concurrent attempts, exactly one reservation succeeded.

## Practice and self-review
- Remove `.thenComparing(Book::id)` and swap `b5` and `b6` in the input. What changes, and why is that a problem
  for a paginated page?
- Replace the merge function with the two-argument `toMap`. Which exception and message do you get now?
- Rewrite `reserve` with `containsKey` and then `put`. Can more than one user win now? Explain why, even if a run
  happens to show 1.
- Add `cancel(bookId, user)` that removes a reservation only if that user holds it. Which single
  `ConcurrentHashMap` method does it?
- Collect the books into a `TreeSet` ordered only by author. How many books does it keep, and why?

## References
- [Java Collections Framework overview (Java 21)](https://docs.oracle.com/en/java/javase/21/core/java-collections-framework.html)
- [`Collectors` (Java 21 API)](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/stream/Collectors.html)
- [`ConcurrentHashMap` (Java 21 API)](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/ConcurrentHashMap.html)
- [Sequenced collections (JEP 431)](https://openjdk.org/jeps/431)
