**Baseline:** Java 25; everything here behaves the same on Java 21. **Prerequisites:** "Collections: choosing List,
Set, Map and Deque, equality and immutability", "Atomics, concurrent collections and coordination" and "OOP,
generics and concurrent work".

## What you will build

This lab builds the book catalogue for the full-stack track. It applies what the prerequisite lessons teach:

- choosing each collection from the operations the catalogue needs,
- an ordering with a tie-breaker, so a page of results is the same on every run,
- rejecting duplicate IDs instead of silently losing a book,
- a reservation that stays correct when 1,000 requests arrive at once.

The lab teaches no new library features. When a step needs the theory, it names the lesson that explains it.

## Start from the operations

Write down what the code must do before you pick a type. For the catalogue:

| Operation | Contract | Choice |
|---|---|---|
| Find a book by ID | key lookup, IDs unique | `Map<String, Book>` |
| List books as they were loaded | stable order | `LinkedHashMap` |
| Show authors alphabetically | sorted keys | `TreeMap` |
| Track which books are reserved, under concurrency | atomic per-key updates | `ConcurrentHashMap` |

`Book` is a record, so its `equals` and `hashCode` come from its components. The collections lesson explains why
that matters for keys, and why a `HashMap` would make the printed order unreliable.

## Step 1: index the books, and reject duplicates

`Collectors.toMap(Book::id, book -> book)` throws `IllegalStateException` when two books share an ID. Its Javadoc:
"If the mapped keys contain duplicates (according to Object.equals(Object)), an IllegalStateException is thrown when
the collection operation is performed." Throwing is better than silently keeping one book, but the message doesn't
say which book. `index` uses the four-argument `toMap`:

- a **merge function** that throws an `IllegalArgumentException` naming the duplicate ID,
- a **map supplier**, `LinkedHashMap::new`, so the index keeps the input order.

## Step 2: group available titles by author

`availableByAuthor` filters out unavailable books, sorts, and then groups:

- `Comparator.comparingInt(Book::year).reversed().thenComparing(Book::id)` sorts newest first and breaks ties by ID.
  Without the tie-breaker, two books from the same year come out in input order, and a paginated list can show a
  book on two pages (the collections lesson explains why sorted collections and pages need one).
- `groupingBy(Book::author, TreeMap::new, mapping(Book::title, toList()))` picks a sorted map for the authors and a
  list of titles for each.

**Sort before grouping.** `groupingBy` hands each element to the downstream collector in the order the stream
presents it; its Javadoc points to `groupingByConcurrent` for when that order is not required. `toList()` collects
"in encounter order". So the titles in each group follow the sort.

## Step 3: reserve a book under concurrency

`ConcurrentHashMap` makes each method call thread-safe, but `containsKey` followed by `put` is two calls: two threads
can both see "not reserved" and both win. `putIfAbsent` does the check and the update in one atomic call. Its Javadoc
describes it as equivalent to the `containsKey`/`put` pair "except that the action is performed atomically", and it
returns `null` only for the caller that inserted. "Atomics, concurrent collections and coordination" covers the other
atomic methods (`computeIfAbsent`, `merge`, `replace`) and where a concurrent collection stops protecting you.

The worked example submits 1,000 reservation attempts with `Executors.newVirtualThreadPerTaskExecutor()` and counts
the winners.

## Worked example

Save as `CatalogueLab.java` and run `java CatalogueLab.java`.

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

Output on JDK 25 (the same on JDK 21):

```text
ids in input order: [b1, b2, b3, b4, b5, b6]
by author: {Bloch=[Effective Java], Goetz=[Java Concurrency in Practice], Martin=[Clean Architecture, The Clean Coder, Clean Craftsmanship]}
empty input: {}
rejected: duplicate book id b2
1000 concurrent reservations of b2, winners: 1
```

`b5` and `b6` share the year 2011, so the ID tie-breaker puts *The Clean Coder* first. `b3` is not available, so it
is filtered out. Of 1,000 concurrent attempts, exactly one reservation succeeded.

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

- [Collectors (JDK 25 API): toMap, groupingBy, mapping, toList](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/stream/Collectors.html)
- [ConcurrentHashMap (JDK 25 API): putIfAbsent](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/concurrent/ConcurrentHashMap.html)
- [Executors (JDK 25 API): newVirtualThreadPerTaskExecutor](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/concurrent/Executors.html)
- [Java Collections Framework overview (JDK 25)](https://docs.oracle.com/en/java/javase/25/core/java-collections-framework.html)
