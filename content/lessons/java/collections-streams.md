**Baseline:** Java 21. **Prerequisites:** Java syntax, generics and lambdas, as in "JDK setup and basics" and "Records, enums and sealed types: modelling data with pattern matching".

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
