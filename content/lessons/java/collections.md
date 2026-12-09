**Baseline:** Java 25; everything here behaves the same on Java 21. **Prerequisites:** "Generics: type parameters,
bounds, wildcards and erasure" and "Records, enums and sealed types: modelling data with pattern matching".

## What you will learn

- The collection interfaces (`List`, `Set`, `Queue`, `Deque`, `Map`) and the main implementations of each.
- How to choose a collection from the operations you need and their documented costs.
- The `equals` and `hashCode` contract, and what breaks in a `HashSet` or `HashMap` when a class gets it wrong.
- Why sorted collections use `compareTo` or a comparator instead of `equals`, and why comparators need a tie-breaker.
- Unmodifiable collections (`List.of`, since Java 9; `List.copyOf`, since Java 10) and unmodifiable views.
- Sequenced collections: `getFirst`, `getLast`, `reversed` and friends (since Java 21, JEP 431).
- `ConcurrentModificationException`, `removeIf`, and the `remove(int)` against `remove(Object)` trap.

Where this shows up: every service method returns or builds collections. Spring Data repositories return `List`s,
JSON arrays become `List`s and objects often become `Map`s. Interviews ask "`ArrayList` or `LinkedList`?", "what
happens if you override `equals` but not `hashCode`?", "how does a `HashMap` behave with a mutable key?" and "what is
the difference between `List.of` and `Collections.unmodifiableList`?".

Streams, which process collections, have their own lesson later in this topic.

## The interfaces

```mermaid
flowchart BT
    accTitle: The collection interfaces since Java 21
    accDescr: Collection extends Iterable. SequencedCollection, Set and Queue extend Collection. List extends SequencedCollection. SequencedSet extends SequencedCollection and Set. SortedSet extends Set and SequencedSet, and NavigableSet extends SortedSet. Deque extends Queue and SequencedCollection. Map is separate from Collection; SequencedMap extends Map, SortedMap extends SequencedMap and NavigableMap extends SortedMap.
    Collection --> Iterable
    SequencedCollection --> Collection
    Set --> Collection
    Queue --> Collection
    List --> SequencedCollection
    SequencedSet --> SequencedCollection
    SequencedSet --> Set
    SortedSet --> SequencedSet
    NavigableSet --> SortedSet
    Deque --> Queue
    Deque --> SequencedCollection
    SequencedMap --> Map
    SortedMap --> SequencedMap
    NavigableMap --> SortedMap
```

An arrow means "extends". `Map` is not a `Collection`: it holds key-value pairs, and you reach its contents through
`keySet()`, `values()` and `entrySet()`.

- **`List`**: ordered, allows duplicates, access by index.
- **`Set`**: no duplicates, as decided by `equals` (or by the comparator, in a sorted set).
- **`Queue`** and **`Deque`**: hold items waiting to be processed; a `Deque` adds and removes at both ends.
- **`Map`**: looks up a value by its key. Keys are unique.

Declare variables and parameters with the interface (`List<Course> courses = new ArrayList<>()`), so the
implementation can change without touching callers.

## Choosing an implementation

Pick the interface from what the code must do, then the implementation from its documented costs:

| Need | Choose | What the Javadoc promises |
|---|---|---|
| A list you append to and read by index | `ArrayList` | `get`, `set`, `size` and more "run in constant time"; `add` runs in "amortized constant time" |
| A stack or a FIFO queue | `ArrayDeque` | most operations in amortized constant time; no `null` elements |
| The smallest (or highest-priority) item next | `PriorityQueue` | O(log(n)) for `offer`, `poll`, `add` and `remove()`; constant time for `peek` |
| Fast lookup by key, order unimportant | `HashMap`, `HashSet` | constant time for `get` and `put` "assuming the hash function disperses the elements properly"; "no guarantees as to the order" |
| Lookup by key, iteration in insertion order | `LinkedHashMap`, `LinkedHashSet` | the encounter order "is normally the order in which keys were inserted" |
| Keys kept sorted, or "the next key above x" | `TreeMap`, `TreeSet` | "guaranteed log(n) time cost" for `containsKey`, `get`, `put` and `remove` |

`LinkedList` is a `List` and a `Deque`, but operations that use an index "will traverse the list from the beginning or
the end". For a list, `ArrayList` is the usual choice; for a stack or queue, `ArrayDeque`.

**Don't print a `HashMap` or `HashSet` in an output that must stay stable.** The order can change between runs, data
sizes or JDK versions. The worked example prints a `TreeMap` and a `LinkedHashSet` for that reason.

## `equals` and `hashCode`

Hash-based collections find an element by its `hashCode` first, then confirm with `equals`. The contract in
`Object`'s Javadoc ties them together: "If two objects are equal according to the equals method, then calling the
hashCode method on each of the two objects must produce the same integer result." `equals` must also be reflexive,
symmetric and transitive.

- **Override both or neither.** A class that overrides only `equals` keeps the default `hashCode`, so two equal
  objects usually land in different buckets and a `HashSet` keeps both (line 2 of the worked example). javac warns
  with `-Xlint:all`:

  ```text
  CollectionsTour.java:23: warning: [overrides] Class Tag overrides equals, but neither it nor any superclass overrides hashCode method
      static class Tag {
             ^
  1 warning
  ```

- **Records get both**, generated from their components, which is why records make good keys.
- **Don't change a key while it is in a map.** The `Map` Javadoc: "The behavior of a map is not specified if the
  value of an object is changed in a manner that affects equals comparisons while the object is a key in the map."
  In line 3, the entry is still there (size 1), but neither the changed key nor a fresh key with the old name finds
  it. Use immutable keys: strings, numbers, enums or records of immutable values.

## Sorted collections use `compareTo`, not `equals`

`TreeSet` and `TreeMap` decide "same element" by `compareTo` (or the comparator you pass), not by `equals`. The
`Comparable` Javadoc calls an ordering **consistent with equals** when `compareTo` returns 0 exactly when `equals`
returns true, and strongly recommends it. `BigDecimal` is the classic exception: `4.0` and `4.00` are not `equals`,
but `compareTo` gives 0, so a `HashSet` keeps both and a `TreeSet` keeps one (line 4).

The same happens with your comparators. A `TreeSet` ordered only by minutes treats two different 40-minute courses
as duplicates and silently drops one. Add a tie-breaker: `comparingInt(Course::minutes).thenComparing(Course::slug)`.

## Unmodifiable collections and views

| Made with | Changes to it | Changes to the source | `null` |
|---|---|---|---|
| `List.of`, `Set.of`, `Map.of` (Java 9) | throw `UnsupportedOperationException` | no source | rejected with `NullPointerException` |
| `List.copyOf`, `Set.copyOf`, `Map.copyOf` (Java 10) | throw | not seen: it is a copy | rejected |
| `Collections.unmodifiableList(list)` | throw | **seen**: queries "read through" to the source | allowed if the source allows it |

From the `List` Javadoc: lists made by `List.of` and `List.copyOf` "disallow null elements", and calling any mutator
"will always cause UnsupportedOperationException to be thrown". `Map.of` and `Map.copyOf` also "reject duplicate keys
at creation time", and their iteration order "is unspecified and is subject to change". `Set.of` likewise does not
promise an order.

Return `List.copyOf(field)` from a getter when callers must not see later changes, and an unmodifiable view when they
should. Line 5 shows the difference. "Unmodifiable" is not "immutable": if the elements are mutable objects, they can
still change.

## Changing a collection while you iterate it

The iterators of `ArrayList`, `HashMap` and the other general-purpose collections are **fail-fast**: if the
collection is structurally modified after the iterator is created, other than through the iterator itself, the
iterator throws `ConcurrentModificationException`. The Javadoc warns that this "cannot be guaranteed" and is for
finding bugs, not for program logic. Removing inside a for-each loop is the common cause (line 6). Use
`removeIf(predicate)`, or an explicit `Iterator` and its `remove()`.

**The `remove` trap.** `List<Integer>` has both `remove(int index)` and `remove(Object o)`. `scores.remove(1)` picks
the `int` version and removes the element **at index 1**:

```text
remove(1): [90, 75, 1]
remove(Integer.valueOf(1)): [90, 75]
```

## Sequenced collections (since Java 21, JEP 431)

Java 21 added interfaces for collections with a defined encounter order. `List`, `Deque`, `LinkedHashSet` and the
sorted sets are `SequencedCollection`s, with `getFirst()`, `getLast()`, `addFirst()`, `addLast()`, `removeFirst()`,
`removeLast()` and `reversed()`. `LinkedHashMap` and the sorted maps are `SequencedMap`s, with `firstEntry()`,
`lastEntry()`, `putFirst()`, `putLast()` and `reversed()`.

- `reversed()` returns a **view**, not a copy, so later changes to the original show through it.
- A sorted set decides its own order, so `TreeSet.addFirst` throws `UnsupportedOperationException`.
- `getFirst()` on an empty list throws `NoSuchElementException`.
- `List.of(...)` lists are sequenced too: `visits.getLast()` in line 7 works without `get(size() - 1)`.

## Common mistakes

- Overriding `equals` without `hashCode`.
- Using a mutable object as a map key or set element, then changing it.
- A comparator with no tie-breaker in a `TreeSet`, `TreeMap` or sorted page of results.
- Relying on `HashMap`, `HashSet`, `Set.of` or `Map.of` iteration order.
- Returning an internal `ArrayList` from a getter, so callers can change your object's state.
- `LinkedList` for random access, or `java.util.Stack` for a stack.
- Removing elements inside a for-each loop.
- `remove(1)` on a `List<Integer>` when you meant the value 1.

## Worked example

`CollectionsTour.java` picks collections by operation, breaks `hashCode` and a map key on purpose, compares sorted
and hash-based sets, and shows views, copies, fail-fast iteration and sequenced methods.

```java
import java.math.BigDecimal;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.ConcurrentModificationException;
import java.util.Deque;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.PriorityQueue;
import java.util.Set;
import java.util.TreeMap;
import java.util.TreeSet;

public class CollectionsTour {
    record Course(String slug, int minutes) {}

    // A class that overrides equals but forgets hashCode.
    static class Tag {
        final String name;
        Tag(String name) { this.name = name; }
        @Override public boolean equals(Object o) { return o instanceof Tag t && t.name.equals(name); }
    }

    // A mutable key: its hashCode changes when name changes.
    static class Key {
        String name;
        Key(String name) { this.name = name; }
        @Override public boolean equals(Object o) { return o instanceof Key k && k.name.equals(name); }
        @Override public int hashCode() { return name.hashCode(); }
    }

    public static void main(String[] args) {
        // 1 Choose by operation.
        List<String> visits = List.of("java", "sql", "java", "spring", "sql", "java");
        Set<String> firstSeen = new LinkedHashSet<>(visits);              // no duplicates, first-seen order
        Map<String, Integer> counts = new TreeMap<>();                     // sorted keys
        for (String v : visits) counts.merge(v, 1, Integer::sum);
        System.out.println("1 list " + visits + " | set " + firstSeen + " | counts " + counts);

        Deque<String> queue = new ArrayDeque<>(List.of("lesson-1", "lesson-2"));
        queue.offerLast("lesson-3");
        PriorityQueue<Course> shortestFirst = new PriorityQueue<>(Comparator.comparingInt(Course::minutes));
        shortestFirst.addAll(List.of(new Course("streams", 40), new Course("records", 25), new Course("generics", 55)));
        System.out.println("  queue poll " + queue.pollFirst() + ", priority queue poll " + shortestFirst.poll().slug());

        // 2 equals without hashCode breaks hash-based collections; a record gets both.
        Set<Tag> tags = new HashSet<>(List.of(new Tag("java"), new Tag("java")));
        Set<Course> courses = new HashSet<>(List.of(new Course("java", 30), new Course("java", 30)));
        System.out.println("2 HashSet size: Tag without hashCode " + tags.size() + ", record " + courses.size());

        // 3 Changing a key while it is in a map.
        Key key = new Key("asha");
        Map<Key, Integer> progress = new HashMap<>();
        progress.put(key, 80);
        key.name = "meera";
        System.out.println("3 after changing the key: size " + progress.size() + ", get " + progress.get(key)
                + ", get(new Key(\"asha\")) " + progress.get(new Key("asha")));

        // 4 Sorted collections use compareTo or the comparator, not equals.
        List<BigDecimal> prices = List.of(new BigDecimal("4.0"), new BigDecimal("4.00"));
        System.out.println("4 4.0 and 4.00: equals " + prices.get(0).equals(prices.get(1)) + ", compareTo "
                + prices.get(0).compareTo(prices.get(1)) + ", HashSet size " + new HashSet<>(prices).size()
                + ", TreeSet size " + new TreeSet<>(prices).size());
        Set<Course> byMinutes = new TreeSet<>(Comparator.comparingInt(Course::minutes));
        byMinutes.addAll(List.of(new Course("streams", 40), new Course("lambdas", 40), new Course("records", 25)));
        Set<Course> byMinutesThenSlug = new TreeSet<>(Comparator.comparingInt(Course::minutes).thenComparing(Course::slug));
        byMinutesThenSlug.addAll(List.of(new Course("streams", 40), new Course("lambdas", 40), new Course("records", 25)));
        System.out.println("  TreeSet by minutes keeps " + byMinutes.size() + ", with a slug tie-breaker keeps " + byMinutesThenSlug.size());

        // 5 Unmodifiable collections and views.
        List<String> source = new ArrayList<>(List.of("a", "b"));
        List<String> view = Collections.unmodifiableList(source);
        List<String> copy = List.copyOf(source);
        source.add("c");
        System.out.println("5 after source.add: view " + view + ", copy " + copy);
        try { copy.add("d"); } catch (UnsupportedOperationException e) { System.out.println("  copy.add: UnsupportedOperationException"); }
        try { List.of("a", null); } catch (NullPointerException e) { System.out.println("  List.of with null: NullPointerException"); }

        // 6 Removing while iterating.
        List<Integer> scores = new ArrayList<>(List.of(90, 40, 75, 30));
        try {
            for (Integer s : scores) if (s < 50) scores.remove(s);
        } catch (ConcurrentModificationException e) {
            System.out.println("6 remove inside for-each: ConcurrentModificationException");
        }
        scores = new ArrayList<>(List.of(90, 40, 75, 30));
        scores.removeIf(s -> s < 50);
        System.out.println("  removeIf: " + scores);

        // 7 Sequenced collections (Java 21).
        LinkedHashMap<String, Integer> recent = new LinkedHashMap<>();
        recent.put("java", 3);
        recent.put("sql", 1);
        recent.putFirst("spring", 2);
        System.out.println("7 " + recent + " first " + recent.firstEntry() + " last " + recent.lastEntry()
                + " reversed " + recent.reversed() + " | list getLast " + visits.getLast());
    }
}
```

Output on JDK 25 (the same on JDK 21):

```text
1 list [java, sql, java, spring, sql, java] | set [java, sql, spring] | counts {java=3, spring=1, sql=2}
  queue poll lesson-1, priority queue poll records
2 HashSet size: Tag without hashCode 2, record 1
3 after changing the key: size 1, get null, get(new Key("asha")) null
4 4.0 and 4.00: equals false, compareTo 0, HashSet size 2, TreeSet size 1
  TreeSet by minutes keeps 2, with a slug tie-breaker keeps 3
5 after source.add: view [a, b, c], copy [a, b]
  copy.add: UnsupportedOperationException
  List.of with null: NullPointerException
6 remove inside for-each: ConcurrentModificationException
  removeIf: [90, 75]
7 {spring=2, java=3, sql=1} first spring=2 last sql=1 reversed {sql=1, java=3, spring=2} | list getLast java
```

What to notice:

- **Line 1:** the `LinkedHashSet` keeps the first-seen order, the `TreeMap` sorts its keys, `merge` counts in one
  call, and the `PriorityQueue` returns the shortest course first regardless of insertion order.
- **Line 2:** two equal `Tag`s both stay in the `HashSet`. Two equal records collapse into one.
- **Line 3:** the entry is in the map, and no key can reach it.
- **Line 4:** `equals` says different, `compareTo` says the same: the hash set and the tree set disagree.
- **Line 5:** the view shows `c`; the copy does not.
- **Line 7:** `putFirst` moved `spring` to the front, and `reversed()` walks the map backwards.

## Practice and self-review

1. Give `Tag` a `hashCode` based on `name`. What does line 2 print now?
2. Replace the `TreeMap` in line 1 with a `HashMap`. What is still guaranteed about the output?
3. Write a getter for a `Course` list field that callers can't change. Which of the three ways in the table fits?
4. The Practice room exercise for this lesson asks you to pick the collections for a lesson-history feature.

Self-review: can you explain, without the code, why changing a key's fields hides its entry in a `HashMap`?

## References

- [Collection (JDK 25 API)](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/Collection.html)
- [List (JDK 25 API): unmodifiable lists, remove(int) and remove(Object)](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/List.html)
- [ArrayList (JDK 25 API): constant and amortized constant time, fail-fast iterators](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/ArrayList.html)
- [LinkedList (JDK 25 API)](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/LinkedList.html)
- [ArrayDeque (JDK 25 API)](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/ArrayDeque.html)
- [PriorityQueue (JDK 25 API)](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/PriorityQueue.html)
- [HashMap (JDK 25 API)](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/HashMap.html)
- [LinkedHashMap (JDK 25 API)](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/LinkedHashMap.html)
- [TreeMap (JDK 25 API)](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/TreeMap.html)
- [Map (JDK 25 API): mutable keys, unmodifiable maps](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/Map.html)
- [Object (JDK 25 API): the equals and hashCode contracts](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/lang/Object.html)
- [Comparable (JDK 25 API): consistent with equals](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/lang/Comparable.html)
- [Collections (JDK 25 API): unmodifiable views](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/Collections.html)
- [SequencedCollection (JDK 25 API, since 21)](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/SequencedCollection.html)
- [SequencedMap (JDK 25 API, since 21)](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/SequencedMap.html)
- [JDK 21 release notes: JEP 431 Sequenced Collections](https://www.oracle.com/java/technologies/javase/21-relnote-issues.html)
