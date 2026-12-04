**Baseline:** Java 21. **Prerequisites:** the `List`, `Set` and `Map` interfaces.

"How does `HashMap` work?" is the most asked Java interview question. Know the mechanism, then the costs and
traps of the other collections.

## How `HashMap` works

1. A `HashMap` holds an array of **buckets** (the table). The default capacity is 16.
2. `put(key, value)` computes `key.hashCode()`, then spreads the high bits into the low bits
   (`h ^ (h >>> 16)`), so keys that differ only in high bits still spread out. The bucket index is
   `hash & (capacity - 1)`. Capacity is always a power of two, so this is a cheap modulo.
3. If the bucket is empty, the entry goes there. Otherwise the map walks the bucket, comparing hashes and then
   `equals`. A matching key gets its value replaced; otherwise the new entry is added to the bucket.
4. When `size` exceeds `capacity × loadFactor` (default load factor 0.75, so 12 entries for 16 buckets), the table
   **doubles** and every entry moves to its new bucket.
5. Since Java 8, adding an entry to a bucket that already holds 8 (`TREEIFY_THRESHOLD`) turns the bucket into a
   **red-black tree**, so the worst case for that bucket is O(log n) rather than O(n): 8 colliding keys are still a
   list, the 9th makes a tree. This only happens once the table has at least 64 buckets
   (`MIN_TREEIFY_CAPACITY`); a smaller table doubles instead, so in a default map 11 colliding keys first grow the
   table from 16 to 64 buckets. A tree turns back into a list when it gets small again, for example when a resize splits it into
   halves of 6 entries or fewer.

`get` and `put` are O(1) on average, given a reasonable `hashCode`. `HashMap` allows one `null` key and `null`
values, keeps no order, and is **not thread-safe**.

**Follow-ups to expect:**
- **Bad `hashCode`:** if every key returns the same hash, all entries share one bucket and performance collapses.
- **Mutable keys:** if a field used by `hashCode` changes after insertion, the entry sits in the wrong bucket and
  can't be found (see the worked example).
- **Pre-sizing:** when you know you'll store about n entries, `HashMap.newHashMap(n)` (Java 19+) avoids resizes.

## The other maps and sets

| Type | Order | Cost | Notes |
|---|---|---|---|
| `HashMap` / `HashSet` | None | O(1) average | `HashSet` is a `HashMap` with dummy values |
| `LinkedHashMap` | Insertion, or access order | O(1) | Access order plus `removeEldestEntry` gives an LRU cache |
| `TreeMap` / `TreeSet` | Sorted | O(log n) | Red-black tree; `floorKey`, `ceilingKey`, `subMap` |
| `ConcurrentHashMap` | None | O(1) average | Thread-safe; no null keys or values; atomic `merge` and `compute` |
| `Hashtable` | None | O(1) | Legacy, every method synchronized. Don't use it in new code |

`TreeMap` and `TreeSet` decide equality with `compareTo` (or the `Comparator`), not `equals`. When those two
disagree, a `TreeSet` and a `HashSet` built from the same elements can have different sizes.

## Lists and queues

- **`ArrayList`**: a resizable array. Get by index is O(1). Appending is O(1) amortised (it grows by about 1.5×).
  Inserting or removing in the middle shifts elements, which is O(n).
- **`LinkedList`**: a doubly linked list. Get by index is O(n). It's O(1) only to insert or remove at a position
  you already hold with an iterator. In practice `ArrayList` is usually faster even for many inserts, because
  arrays are cache-friendly and a linked list allocates a node per element.
- **`ArrayDeque`**: use it for stacks and queues, instead of the legacy `Stack` class or `LinkedList`.
- **`PriorityQueue`**: a binary heap. `offer` and `poll` are O(log n), `peek` is O(1). Iterating it does **not**
  return elements in priority order.

## Fail-fast iterators

Iterators of `ArrayList`, `HashMap` and most non-concurrent collections are **fail-fast**. If the collection is
structurally modified during iteration, other than through the iterator itself, the next `next()` throws
`ConcurrentModificationException`. This is best-effort bug detection, not a thread-safety guarantee. To remove
while iterating, use `iterator.remove()` or `removeIf`.

Concurrent collections' iterators are **weakly consistent**: they never throw this exception, and may or may not
show changes made after the iterator was created.

## Worked example

Save as `CollectionsDemo.java`.

```java
import java.math.BigDecimal;
import java.util.*;

public class CollectionsDemo {
    static final class MutableKey {
        int id;

        MutableKey(int id) { this.id = id; }

        @Override public boolean equals(Object o) { return o instanceof MutableKey k && k.id == id; }
        @Override public int hashCode() { return Integer.hashCode(id); }
    }

    public static void main(String[] args) {
        var key = new MutableKey(1);
        Map<MutableKey, String> map = new HashMap<>();
        map.put(key, "first");
        key.id = 2;                         // the hash changes after insertion
        System.out.println(map.get(key) + " " + map.get(new MutableKey(1)) + " " + map.size());

        var values = List.of(new BigDecimal("1.0"), new BigDecimal("1.00"));
        System.out.println(new HashSet<>(values).size() + " " + new TreeSet<>(values).size());

        List<Integer> numbers = new ArrayList<>(List.of(1, 2, 3, 4));
        try {
            for (Integer n : numbers) {
                if (n % 2 == 0) numbers.remove(n);
            }
        } catch (ConcurrentModificationException e) {
            System.out.println("ConcurrentModificationException, list is now " + numbers);
        }
        numbers.removeIf(n -> n % 2 == 0);
        System.out.println(numbers);
    }
}
```

Run `java CollectionsDemo.java`. Expected output:

```text
null null 1
2 1
ConcurrentModificationException, list is now [1, 3, 4]
[1, 3]
```

- **First line:** the entry is still in the map, but neither key finds it. `key` now hashes to a different bucket.
  `new MutableKey(1)` finds the right bucket, but `equals` fails against the changed key.
- **Second line:** `BigDecimal.equals` compares scale, so `1.0` and `1.00` are different to a `HashSet`. Their
  `compareTo` is 0, so they are one element to a `TreeSet`.
- **Third line:** the loop removed `2` and then failed. A failed loop can leave the collection half-changed.

## Practise it

**Practice:** Build an LRU cache with capacity 3 on `LinkedHashMap`, using access order and `removeEldestEntry`.
Explain its complexity, and what you would change to make it safe for many threads.

## References
- [`HashMap` implementation notes (JDK source)](https://github.com/openjdk/jdk/blob/master/src/java.base/share/classes/java/util/HashMap.java)
- [`ConcurrentHashMap`](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/ConcurrentHashMap.html)
- [`LinkedHashMap.removeEldestEntry`](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/LinkedHashMap.html#removeEldestEntry(java.util.Map.Entry))
