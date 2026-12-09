**Baseline:** Java 21. **Prerequisites:** Java syntax, generics and lambdas, as in "JDK setup and basics", "Generics: type parameters, bounds, wildcards and erasure" and "Records, enums and sealed types: modelling data with pattern matching".

## What you will learn
You will pick a collection by the operations you need, and write stream pipelines that build new results without changing their source.

## Choose by operation, not by habit
The interfaces describe contracts. A `List` keeps order and allows duplicates. A `Set` rejects duplicates. A `Map` finds values by key. A `Deque` adds and removes at both ends. Choose the interface first, then the implementation:

| Need | Implementation |
|---|---|
| Ordered items, mostly appends | `ArrayList` |
| Fast lookup by key | `HashMap` |
| Keys kept sorted | `TreeMap`, `TreeSet` |
| Stack or queue | `ArrayDeque` |

Declare variables with the interface type, as in `List<String> names = new ArrayList<>()`, so you can swap the implementation later. `HashMap` and `HashSet` define no iteration order. When order matters, use `TreeMap` for sorted keys or `LinkedHashMap` for insertion order.

`List.of`, `Set.of` and `Map.of` create unmodifiable collections. Calling `add` on one throws `UnsupportedOperationException`. Use them for constants and for values callers must not change.

## Sequenced collections (since Java 21, JEP 431)
Java 21 added interfaces for collections with a defined encounter order. `List`, `Deque`, `LinkedHashSet` and the sorted sets are `SequencedCollection`s: they share `getFirst()`, `getLast()`, `addFirst()`, `addLast()`, `removeFirst()`, `removeLast()` and `reversed()`. `LinkedHashMap` and the sorted maps are `SequencedMap`s, with `firstEntry()`, `lastEntry()`, `putFirst()`, `putLast()` and `reversed()`.

- `reversed()` returns a **view**, not a copy, so later changes to the original show through it.
- A sorted set decides its own order, so `TreeSet.addFirst` always throws `UnsupportedOperationException`.
- `getFirst()` on an empty list throws `NoSuchElementException`, as `get(0)` would fail too.

```java
import java.util.*;

public class Sequenced {
    public static void main(String[] args) {
        List<String> path = new ArrayList<>(List.of("setup", "types", "control flow"));
        path.addFirst("welcome");
        path.addLast("strings");
        List<String> backwards = path.reversed();
        path.add("classes");                             // the reversed view sees later changes
        System.out.println("list first " + path.getFirst() + ", last " + path.getLast() + ", reversed " + backwards);

        LinkedHashMap<String, Integer> xp = new LinkedHashMap<>();
        xp.put("Asha", 40);
        xp.put("Ravi", 105);
        xp.putFirst("Meera", 70);
        System.out.println("map " + xp + ", firstEntry " + xp.firstEntry() + ", lastEntry " + xp.lastEntry() + ", reversed " + xp.reversed());

        TreeSet<String> tags = new TreeSet<>(List.of("sql", "java", "spring"));
        String added;
        try { tags.addFirst("aws"); added = "added"; } catch (UnsupportedOperationException e) { added = "UnsupportedOperationException"; }
        System.out.println("TreeSet first " + tags.getFirst() + ", last " + tags.getLast() + ", addFirst: " + added);

        String empty;
        try { new ArrayList<String>().getFirst(); empty = "no exception"; } catch (NoSuchElementException e) { empty = "NoSuchElementException"; }
        System.out.println("getFirst on an empty list: " + empty);
    }
}
```

Output on JDK 25 (the same on JDK 21):

```text
list first welcome, last classes, reversed [classes, strings, control flow, types, setup, welcome]
map {Meera=70, Asha=40, Ravi=105}, firstEntry Meera=70, lastEntry Ravi=105, reversed {Ravi=105, Asha=40, Meera=70}
TreeSet first java, last sql, addFirst: UnsupportedOperationException
getFirst on an empty list: NoSuchElementException
```

## Streams are pipelines
A stream has a source, zero or more intermediate operations such as `filter` and `map`, and one terminal operation such as `collect`. Intermediate operations are lazy: nothing runs until the terminal operation asks for results. A stream never modifies its source, and you can consume it only once.

`Collectors.groupingBy` builds a map from a classifier function. Its three-argument form also chooses the map type and how each group's values combine, for example with `Collectors.counting()`. Keep lambdas free of side effects: let a collector build the result instead of adding to an outside list.

## Worked example
Save as `Words.java` and run `java Words.java`:

```java
import java.util.*;
import java.util.stream.*;

public class Words {
    public static void main(String[] args) {
        List<String> words = List.of("kubernetes", "java", "terraform", "go", "java", "helm");

        Set<String> unique = new TreeSet<>(words);
        System.out.println(unique);

        Map<String, Long> counts = words.stream()
            .collect(Collectors.groupingBy(w -> w, TreeMap::new, Collectors.counting()));
        System.out.println(counts);

        Map<Integer, List<String>> byLength = unique.stream()
            .filter(w -> w.length() > 2)
            .collect(Collectors.groupingBy(String::length, TreeMap::new, Collectors.toList()));
        System.out.println(byLength);
    }
}
```

Expected output:

```text
[go, helm, java, kubernetes, terraform]
{go=1, helm=1, java=2, kubernetes=1, terraform=1}
{4=[helm, java], 9=[terraform], 10=[kubernetes]}
```

The `TreeSet` drops the duplicate `java` and sorts the words. The filter removes `go`.

## Practice and self-review
- Replace `TreeSet` with `HashSet`. Is the printed order still guaranteed?
- Call `words.add("rust")` and explain the exception.
- Compute the average length with `mapToInt(String::length).average()`. Why is the result an `OptionalDouble`?
- Which collection suits browser back navigation?

## References
- [java.util API](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/package-summary.html)
- [java.util.stream API](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/stream/package-summary.html)
- [SequencedCollection (JDK 25 API, since 21)](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/SequencedCollection.html)
- [SequencedMap (JDK 25 API, since 21)](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/SequencedMap.html)
- [JDK 21 release notes: JEP 431 Sequenced Collections](https://www.oracle.com/java/technologies/javase/21-relnote-issues.html)
