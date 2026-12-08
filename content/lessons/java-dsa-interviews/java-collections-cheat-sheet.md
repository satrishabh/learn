**Baseline:** Java 25; everything here also works on Java 21. Costs are the ones the JDK 25 API documentation states. **Prerequisite:** the previous lesson, on how coding rounds work.

## What you will learn

- Which JDK class to reach for when a problem needs a stack, a queue, a heap, a sorted map or a counter.
- What each common operation costs, as the JDK documentation states it, so you can say the complexity of your
  solution without guessing.
- How to sort with comparators that are correct and readable.
- The API traps that break otherwise correct solutions.

## Pick the structure by the question it answers

Most coding-round problems need one of a few questions answered quickly. Map the question to the class:

| The problem keeps asking | Use | Fast operations (JDK 25 docs) |
|---|---|---|
| "What is at index i?" | `int[]`, `ArrayList` | `get`, `set`, `size` in constant time; `add` at the end amortised constant |
| "Have I seen this?" / "How many times?" | `HashSet`, `HashMap` | `add`, `contains`, `get`, `put` in constant time if the hash spreads keys well |
| "What came in last?" (stack) | `ArrayDeque` | `push`, `pop`, `peek`: amortised constant |
| "What came in first?" (queue, BFS) | `ArrayDeque` | `offer`, `poll`, `peek`: amortised constant |
| "What is the smallest (or largest) now?" | `PriorityQueue` | `offer`, `poll` in O(log n); `peek` in constant time |
| "What is the nearest key below or above x?" | `TreeMap`, `TreeSet` | `get`, `put`, `remove` in guaranteed O(log n); `floorKey` and `ceilingKey` walk the same red-black tree |
| "Keep insertion order" | `LinkedHashMap`, `LinkedHashSet` | like `HashMap`, plus a predictable iteration order |

And the operations that look cheap but scan the whole structure: `ArrayList.add(0, x)` and `remove(i)` shift
elements; `contains` on any list is linear; `ArrayDeque.contains` and `remove(Object)` are linear;
`PriorityQueue.contains` and `remove(Object)` are linear; `LinkedList.get(i)` walks the list from the nearer end.

## Stacks and queues: ArrayDeque

`ArrayDeque` (since Java 6) is both your stack and your queue. Its documentation says it is likely to be faster
than `Stack` used as a stack and faster than `LinkedList` used as a queue, and `Stack`'s own documentation points
you to `Deque` instead.

```java
Deque<Character> open = new ArrayDeque<>();   // stack: push, pop, peek at the head
Deque<String> queue = new ArrayDeque<>();     // queue: offer at the tail, poll from the head
```

Two rules: `ArrayDeque` rejects `null` elements, and `pop` on an empty deque throws `NoSuchElementException` while
`poll` returns `null`. Check `isEmpty()` before you pop.

## Heaps: PriorityQueue

`PriorityQueue` is a heap (the JDK 25 source implements it as a balanced binary heap in an array) whose head is the
least element by natural order or by your comparator. For a
max-heap, pass `Comparator.reverseOrder()`. For "the k largest", keep a min-heap of size k and drop the head when
it grows past k.

Its iterator and `toString` do not visit elements in priority order. Only `poll` (and `peek` for the head) give
you the order you want, as the worked example shows.

## Sorted maps: TreeMap

`TreeMap` keeps keys sorted in a red-black tree and answers range questions: `floorKey(x)` (largest key at most x), `ceilingKey(x)`
(smallest key at least x), `firstKey`, `lastKey`, `headMap`, `tailMap`, and `pollFirstEntry`. Reach for it when a
problem says "the closest", "the next larger" or "everything between".

## Counting: HashMap idioms

`merge` (since Java 8) counts in one call, and `getOrDefault` reads a count that may not exist:

```java
counts.merge(slug, 1, Integer::sum);
int n = counts.getOrDefault("graphs", 0);
```

`computeIfAbsent(key, k -> new ArrayList<>()).add(value)` groups values under a key. `HashMap` iteration order is
not specified: if the answer must be in key order, copy to a `TreeMap` or sort the keys.

## Sorting and comparators

- `Arrays.sort(int[])` uses a Dual-Pivot Quicksort with O(n log n) performance. Stability doesn't arise for plain
  numbers: two equal `int` values can't be told apart.
- `Arrays.sort(Object[])`, `List.sort` and `Collections.sort` are guaranteed stable: equal elements keep their
  order. That lets you sort by one key and keep an earlier order for ties.
- Build comparators from keys: `Comparator.comparingInt(Lesson::minutes)`, then `.reversed()`, then
  `.thenComparing(Lesson::slug)`. They read like the problem statement and can't overflow.
- Never write `(a, b) -> a - b` for `int` keys. The subtraction overflows for values far apart, and the sort comes
  out wrong. Use `Integer::compare` or `Comparator.comparingInt`.

## Lists and strings: small things that cost time

- `List.of(...)` (since Java 9) is unmodifiable and throws `NullPointerException` for a `null` element.
- `Arrays.asList(...)` returns a fixed-size list backed by the array: `set` works, `add` and `remove` throw
  `UnsupportedOperationException`. Wrap it, `new ArrayList<>(Arrays.asList(...))`, when you need to grow it.
- `list.getFirst()` and `list.getLast()` (since Java 21, sequenced collections, JEP 431) read the ends of a list.
- Strings are immutable. Building a string with `+=` in a loop copies the text every time; use a `StringBuilder`
  and `append`, then `toString()` once. `new StringBuilder(s).reverse()` reverses a string.
- `char` arithmetic gives an index: `c - 'a'` is 0 for `'a'`, so `int[26]` counts lower-case letters.

## Common mistakes

- Using `Stack` or `LinkedList` out of habit. `ArrayDeque` is the documented choice for both jobs.
- Printing a `PriorityQueue` to debug and trusting the order you see.
- Saying "a hash map is O(1)" without the condition: it is constant time on average if keys spread across
  buckets. Be ready to say what happens with many colliding keys.
- Comparing with `a - b`, or comparing two `Integer` counts with `==` (see the previous lesson).
- Calling `add` on the list from `Arrays.asList`, or putting `null` in `List.of`.

## Worked example

`CollectionsTour.java` runs each structure on data from this platform: a bracket check with a stack, a queue of
lessons, a heap of scores, badge thresholds in a `TreeMap`, read counts in a `HashMap`, sorting lessons, and the
traps.

```java
import java.util.*;

public class CollectionsTour {
    record Lesson(String slug, int minutes) {}

    // Stack with ArrayDeque: push, pop and peek all work at the head. O(n) for the whole string.
    static boolean balanced(String text) {
        Deque<Character> open = new ArrayDeque<>();
        for (char c : text.toCharArray()) {
            switch (c) {
                case '(', '[', '{' -> open.push(c);
                case ')', ']', '}' -> {
                    if (open.isEmpty()) return false;
                    char top = open.pop();
                    if ("([{".indexOf(top) != ")]}".indexOf(c)) return false;
                }
                default -> { }
            }
        }
        return open.isEmpty();
    }

    public static void main(String[] args) {
        System.out.println("1 balanced: " + balanced("f(a[i]) { }") + " " + balanced("(]") + " " + balanced("(("));

        Deque<String> queue = new ArrayDeque<>();
        queue.offer("intro"); queue.offer("arrays"); queue.offer("maps");
        System.out.println("2 queue poll: " + queue.poll() + ", then " + queue.peek());

        PriorityQueue<Integer> minHeap = new PriorityQueue<>(List.of(40, 10, 30, 20, 5));
        System.out.println("3 heap toString: " + minHeap + ", peek: " + minHeap.peek());
        List<Integer> polled = new ArrayList<>();
        while (!minHeap.isEmpty()) polled.add(minHeap.poll());
        PriorityQueue<Integer> maxHeap = new PriorityQueue<>(Comparator.reverseOrder());
        maxHeap.addAll(List.of(40, 10, 30));
        System.out.println("  poll order: " + polled + ", max-heap peek: " + maxHeap.peek());

        TreeMap<Integer, String> badges = new TreeMap<>(Map.of(0, "new", 100, "bronze", 500, "silver", 2000, "gold"));
        System.out.println("4 badge for 750 points: " + badges.floorEntry(750).getValue()
                + ", next at: " + badges.ceilingKey(751) + ", first: " + badges.firstKey());

        Map<String, Integer> reads = new HashMap<>();
        for (String slug : List.of("maps", "intro", "maps", "heaps", "maps")) reads.merge(slug, 1, Integer::sum);
        System.out.println("5 reads of maps: " + reads.get("maps") + ", of graphs: " + reads.getOrDefault("graphs", 0)
                + ", sorted: " + new TreeMap<>(reads));

        List<Lesson> lessons = new ArrayList<>(List.of(
                new Lesson("maps", 20), new Lesson("intro", 10), new Lesson("heaps", 20), new Lesson("arrays", 10)));
        lessons.sort(Comparator.comparingInt(Lesson::minutes));
        System.out.println("6 stable by minutes: " + lessons.stream().map(Lesson::slug).toList());
        lessons.sort(Comparator.comparingInt(Lesson::minutes).reversed().thenComparing(Lesson::slug));
        System.out.println("  minutes desc, then slug: " + lessons.stream().map(Lesson::slug).toList()
                + ", first: " + lessons.getFirst().slug());

        List<Integer> fixed = Arrays.asList(3, 1, 2);
        try { fixed.add(4); } catch (UnsupportedOperationException e) { System.out.println("7 Arrays.asList add: " + e.getClass().getSimpleName()); }
        fixed.set(0, 9);
        System.out.println("  but set works: " + fixed);
        try { List.of("a", null); } catch (NullPointerException e) { System.out.println("  List.of with null: NullPointerException"); }

        Integer[] values = {Integer.MIN_VALUE, 5, -3};
        Arrays.sort(values, (a, b) -> a - b);
        System.out.println("8 sorted with a - b: " + Arrays.toString(values));
        Arrays.sort(values, Integer::compare);
        System.out.println("  sorted with Integer::compare: " + Arrays.toString(values));

        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < 5; i++) sb.append(i).append(i < 4 ? "," : "");
        System.out.println("9 built: " + sb + ", reversed: " + new StringBuilder("level-up").reverse());
    }
}
```

Output on JDK 25 (the same on JDK 21):

```text
1 balanced: true false false
2 queue poll: intro, then arrays
3 heap toString: [5, 10, 30, 20, 40], peek: 5
  poll order: [5, 10, 20, 30, 40], max-heap peek: 40
4 badge for 750 points: silver, next at: 2000, first: 0
5 reads of maps: 3, of graphs: 0, sorted: {heaps=1, intro=1, maps=3}
6 stable by minutes: [intro, arrays, maps, heaps]
  minutes desc, then slug: [heaps, maps, arrays, intro], first: heaps
7 Arrays.asList add: UnsupportedOperationException
  but set works: [9, 1, 2]
  List.of with null: NullPointerException
8 sorted with a - b: [-3, 5, -2147483648]
  sorted with Integer::compare: [-2147483648, -3, 5]
9 built: 0,1,2,3,4, reversed: pu-level
```

What to notice:

- Line 3: the heap prints `[5, 10, 30, 20, 40]`, its internal array, not sorted order. Polling gives the sorted
  order.
- Line 6: sorting by minutes alone keeps `intro` before `arrays` and `maps` before `heaps`, their original order,
  because `List.sort` is stable.
- Line 8: with `a - b`, `5 - Integer.MIN_VALUE` overflows to a negative number, so the comparator claims 5 is less
  than `MIN_VALUE` and the "sorted" array is wrong. `Integer::compare` gets it right.

**Complexity of the bracket check:** O(n) time and O(n) space for the stack in the worst case (all openers).

## Practice and self-review

1. Without running it, say what `badges.floorEntry(99).getValue()` and `badges.ceilingKey(2001)` return. (The
   second is `null`: no key is that large.)
2. Rewrite line 6 to sort by slug length, then alphabetically. Which comparator methods do you need?
3. The Practice room exercise for this lesson asks you to pick structures for a leaderboard and defend the cost of
   each operation.

Self-review: for each row of the first table, can you name the class and the cost of its main operation without
looking?

## References

- [ArrayDeque (JDK 25 API)](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/ArrayDeque.html)
- [PriorityQueue (JDK 25 API)](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/PriorityQueue.html)
- [TreeMap (JDK 25 API)](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/TreeMap.html)
- [HashMap (JDK 25 API)](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/HashMap.html)
- [ArrayList (JDK 25 API)](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/ArrayList.html)
- [LinkedList (JDK 25 API)](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/LinkedList.html)
- [Stack (JDK 25 API)](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/Stack.html)
- [Arrays (JDK 25 API): sort, asList](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/Arrays.html)
- [Collections (JDK 25 API): sort is stable](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/Collections.html)
- [List (JDK 25 API): of, getFirst](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/List.html)
- [Comparator (JDK 25 API)](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/Comparator.html)
- [JEP 431: Sequenced Collections](https://openjdk.org/jeps/431)
