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

## Interview questions

**Q: You step backwards through a circular array with `(i - 1) % n`. What goes wrong at `i = 0`?**
`%` keeps the sign of the left operand, so `-1 % 5` is `-1` and `-7 % 3` is `-1`: an index out of bounds.
`Math.floorMod(-1, 5)` is `4` and `Math.floorMod(-7, 3)` is `2`, which is what a wrap-around needs. `(i - 1 + n) % n`
also works when `i` is never below `0`.

**Q: What do `System.out.println('a' + 1)` and `sb.append('a' + 1)` print?**
`98` both times: `char + int` is an `int`. Cast back for the letter: `(char) ('a' + 1)` is `b`. Order matters too:
`"x" + 'a' + 1` is `"xa1"`, because the string comes first.

**Q: You used `ArrayDeque` as a stack and printed it. Why is the order reversed compared with `Stack`?**
After pushing 1, 2 and 3, an `ArrayDeque` prints `[3, 2, 1]` and a `Stack` prints `[1, 2, 3]`. `push` adds at the
front of a deque, so iteration runs from the top down, while `Stack` extends `Vector` and iterates from the bottom up.
`peek()` returns `3` for both. `ArrayDeque` also rejects `null`, so `offer(null)` throws `NullPointerException`.

**Q: How many parts does `"a,b,,".split(",")` return?**
`2`: trailing empty strings are removed. `split(",", -1)` keeps them and returns `4`. A leading separator is kept
as an empty first part (`",a"` gives `[, a]`), and `"".split(",")` returns one empty string, not zero parts. The
argument is a regex: `"a.b.c".split(".")` returns `0` parts, because every character matches; use `"\\."`, `"[.]"`
or `Pattern.quote(".")`. Likewise, `"a|b".split("|")` splits between every character, giving 3 parts.

**Q: Why does `Arrays.fill(grid, new int[3])` make every row change together?**
It stores the same `int[]` object in every row. After `grid[0][0] = 1`, the grid was `[[1, 0, 0], [1, 0, 0], [1, 0, 0]]`.
Use `new int[rows][cols]`, or create each row in a loop. `Arrays.deepToString` is the quick way to print a grid.

**Q: How do you sort an `int[]` in descending order?**
`Arrays.sort(a, Collections.reverseOrder())` doesn't compile ("no suitable method found"): comparators work only on
object arrays. Sort ascending and reverse the array in place, which stays O(n log n) with no boxing, or box it:
`Arrays.stream(a).boxed().sorted(Comparator.reverseOrder()).mapToInt(Integer::intValue).toArray()` gave `[3, 2, 1]`.

## Practise it

**Practice:** Solve "valid brackets" using an `ArrayDeque<Character>` as a stack, in under 15 minutes, while
talking. Then review your code against the trap list above.

## References
- [`PriorityQueue`](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/PriorityQueue.html)
- [`ArrayDeque`](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/ArrayDeque.html)
- [`Math.addExact` and other exact arithmetic](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/Math.html#addExact(int,int))
