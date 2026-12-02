**Baseline:** Java 21. **Prerequisites:** the Coding Interviews track; collections (step 5).

In a coding round, the algorithm matters most, but the Java you write is judged too. Clean, idiomatic Java with
no hidden bugs is a strong signal. This lesson covers the toolkit and the traps.

## Choose the right structure quickly

| You need | Use | Avoid |
|---|---|---|
| Count or look up by key | `HashMap` with `merge` or `getOrDefault` | `containsKey` then `get` then `put` |
| Seen-before checks | `HashSet` | Scanning a list |
| Stack | `ArrayDeque` with `push`/`pop`/`peek` | `Stack` (legacy, synchronized) |
| Queue for BFS | `ArrayDeque` with `offer`/`poll` | `LinkedList` |
| Top-k or next-smallest | `PriorityQueue` (a min-heap by default) | Sorting everything for each query |
| Nearest key above or below | `TreeMap` with `floorKey`/`ceilingKey` | A linear scan |
| A pair or tuple | A local `record Pair(int a, int b)` | `int[]` with comments about what index 0 means |
| Build a string | `StringBuilder` | `+=` in a loop |

A max-heap is `new PriorityQueue<>(Comparator.reverseOrder())`.

## Traps that cost points

- **Integer overflow.** `int` is 32-bit and wraps silently. Use `long` for sums and products. Compute a midpoint
  as `lo + (hi - lo) / 2`. Use `Math.addExact` when overflow must fail loudly.
- **Comparator by subtraction.** `(a, b) -> a - b` overflows for large values of opposite sign. Use
  `Integer.compare(a, b)` or `Comparator.comparingInt(...)`.
- **Boxed comparisons.** `map.get(a) == map.get(b)` compares `Integer` references, which fails above 127. Use
  `equals`, or unbox first.
- **Characters.** `c - 'a'` gives a letter's index 0 to 25, which is handy for `int[26]` counts.
  `Character.isLetterOrDigit` helps with cleanup.
- **Sorting.** `Arrays.sort(int[])` uses a dual-pivot quicksort and isn't stable (stability doesn't matter for
  primitives). Sorting objects uses TimSort, which is stable. You can't sort an `int[]` with a comparator: box it
  to `Integer[]`, or sort with a key.
- **Mutating while iterating** throws `ConcurrentModificationException`. Collect changes, or use `removeIf`.
- **Recursion depth.** Deep recursion on a 100,000-node input can throw `StackOverflowError`. Mention an iterative
  version with an explicit `ArrayDeque`.

## Talk about complexity in Java terms

Know the costs behind the calls you make. `list.remove(0)` on an `ArrayList` is O(n). `String.substring` copies
the characters (it has since Java 7u6), so it's O(length). `contains` on a `List` is O(n). `sort` is
O(n log n). Saying "this `contains` is O(n), so I'll switch to a `HashSet`" shows you understand what the code does.

## Worked example: top k frequent words

**Problem:** given an array of words and `k`, return the `k` most frequent words, most frequent first. Break ties
alphabetically.

**Approach:** count with a `HashMap` (O(n)). Keep a min-heap of at most `k` entries, ordered so that the
"weakest" entry is on top: lowest count first, and for equal counts the alphabetically later word first. After
each insert, evict the weakest when the heap grows past `k`. Total cost O(n log k) time and O(n) space.

Save as `TopKFrequent.java`.

```java
import java.util.*;

public class TopKFrequent {
    static List<String> topK(String[] words, int k) {
        Map<String, Integer> counts = new HashMap<>();
        for (String w : words) counts.merge(w, 1, Integer::sum);

        Comparator<Map.Entry<String, Integer>> weakestFirst =
                Map.Entry.<String, Integer>comparingByValue()
                        .thenComparing(Map.Entry.<String, Integer>comparingByKey().reversed());
        PriorityQueue<Map.Entry<String, Integer>> heap = new PriorityQueue<>(weakestFirst);
        for (var entry : counts.entrySet()) {
            heap.offer(entry);
            if (heap.size() > k) heap.poll();   // drop the weakest
        }

        var result = new ArrayList<String>();
        while (!heap.isEmpty()) result.add(heap.poll().getKey());
        Collections.reverse(result);            // strongest first
        return result;
    }

    public static void main(String[] args) {
        String[] words = {"java", "spring", "java", "jvm", "spring", "java", "gc", "jvm"};
        System.out.println(topK(words, 2));
        System.out.println(topK(new String[] {"b", "a", "c"}, 2));

        int a = Integer.MIN_VALUE, b = 1;
        System.out.println(a - b > 0 ? "subtraction says a > b" : "subtraction says a < b");
        System.out.println(Integer.compare(a, b) < 0 ? "compare says a < b" : "compare says a > b");
    }
}
```

Run `java TopKFrequent.java`. Expected output:

```text
[java, jvm]
[a, b]
subtraction says a > b
compare says a < b
```

`jvm` and `spring` both appear twice; `jvm` wins the alphabetical tie-break. The last two lines show the
subtraction comparator getting the order wrong because `Integer.MIN_VALUE - 1` overflows to `Integer.MAX_VALUE`.

**Tests to say aloud:** `k` equal to the number of distinct words, all words tied, a single word, an empty array.
Decide and state what happens if `k` is larger than the number of distinct words: here, you get all of them.

## Practise it

**Practice:** Solve "valid brackets" using an `ArrayDeque<Character>` as a stack, in under 15 minutes, while
talking. Then review your code against the trap list above.

## References
- [`PriorityQueue`](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/PriorityQueue.html)
- [`ArrayDeque`](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/ArrayDeque.html)
- [`Math.addExact` and other exact arithmetic](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/Math.html#addExact(int,int))
