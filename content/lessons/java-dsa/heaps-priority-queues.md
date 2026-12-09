**Baseline:** Java 25; everything here also works on Java 21. **Prerequisites:** "Trees and binary search trees:
traversals, BST operations, balance, and TreeMap with NavigableMap" in this topic.

## What you will learn

- What a binary heap is, and how it stores a tree in a plain array.
- How to build a min-heap by hand: add with sift-up, poll with sift-down, and building a heap from a list in O(n).
- How `java.util.PriorityQueue` behaves: least element first, comparators for max-heaps and ties, and an iteration
  order that is not sorted.
- The top-k pattern: keep the k largest of n values in O(n log k) with a heap of size k.

Where this shows up: whenever the next item to handle is "the smallest" or "the most urgent": tasks by due date,
scheduled jobs, the best k scores, merging sorted streams, and shortest-path search on graphs (a later lesson in this
topic). Interviews use heaps for "k largest", "k closest", "merge k sorted lists" and "running median".

## A tree in an array

A **binary min-heap** is a binary tree with two rules:

- **Shape:** every level is full except possibly the last, which fills from the left. That makes the tree as short as
  possible: about log₂ n levels.
- **Order:** no child is smaller than its parent, so the smallest element is at the root. Siblings are in no
  particular order, which is what makes a heap cheaper to maintain than a sorted list or a search tree.

Because of the shape rule, the tree fits in an array with no gaps and no references. The root is at index 0, and the
children of index `i` are at `2i + 1` and `2i + 2`; the parent of `i` is at `(i - 1) / 2`. The JDK 25 `PriorityQueue`
source describes its own array the same way.

```mermaid
flowchart TD
    accTitle: The heap from line 1 as a tree and as an array
    accDescr: The array 58, 80, 65, 91, 88, 72, 77 drawn as a tree. Index 0 holds 58, the root. Its children are index 1 holding 80 and index 2 holding 65. The children of 80 are 91 at index 3 and 88 at index 4. The children of 65 are 72 at index 5 and 77 at index 6. Every parent is smaller than its children.
    A["[0] 58"] --> B["[1] 80"]
    A --> C["[2] 65"]
    B --> D["[3] 91"]
    B --> E["[4] 88"]
    C --> F["[5] 72"]
    C --> G["[6] 77"]
```

## Build a min-heap

The worked example's `MinHeap<E>` takes a `Comparator`, so the same code makes a min-heap or, with a reversed
comparator, a max-heap.

- **`peek`** returns the root: O(1).
- **`add`** puts the new element at the end of the array, then **sifts it up**: while it is smaller than its parent,
  swap them. At most one swap per level: O(log n).
- **`poll`** removes the root, moves the last element into its place, then **sifts it down**: swap it with its smaller
  child while that child is smaller. O(log n).
- **`heapify`** builds a heap from a whole list at once: sift down every parent, from the last one (`n / 2 - 1`) back to
  the root. Most elements sit near the bottom and move only a little, so the total is O(n), not O(n log n). The JDK
  source calls this "the classic algorithm due to Floyd (1964)" and notes it "is known to be O(size)".

Line 1 adds seven scores and shows the array, `[58, 80, 65, 91, 88, 72, 77]`: 58 is at the root, and the rest is
not sorted. Polling seven times gives them in order, which is **heap sort**: n polls, O(n log n).

Line 2 counts comparisons to build a heap of 1,023 keys. With random keys, adding one by one took 2,317 and heapify
1,938. With keys in descending order, every add sifts all the way to the root: 8,194 comparisons one by one against
2,026 with heapify. When you have all the elements up front, build the heap in one go: in the JDK 25 source,
`new PriorityQueue<>(collection)` heapifies any collection that is not already a sorted set or a priority queue.

## PriorityQueue

`PriorityQueue` (since Java 1.5) is "an unbounded priority queue based on a priority heap". From its documentation:

- "The head of this queue is the least element" by natural ordering or by the comparator. "If multiple elements are
  tied for least value, the head is one of those elements -- ties are broken arbitrarily."
- `offer`, `add`, `poll` and `remove()` are O(log n); `peek`, `element` and `size` are O(1); `remove(Object)` and
  `contains(Object)` are linear.
- It "does not permit null elements" (line 6).
- The iterator is "not guaranteed to traverse the elements of the priority queue in any particular order". Printing
  the queue shows the array order, not sorted order: line 3 prints `[58, 80, 65, 91, 88, 72, 77]`. Poll to get
  elements in order, or sort a copy (`Arrays.sort(pq.toArray())`, as the documentation suggests).
- It is not synchronized. For a priority queue shared between threads, the documentation points to
  `PriorityBlockingQueue`.

Comparators do the rest (line 4):

- **Max-heap:** `new PriorityQueue<>(Comparator.reverseOrder())` puts the largest first.
- **By a field, with a tie-breaker:** `Comparator.comparingInt(Task::dueDay).thenComparing(Task::learner)` orders tasks
  by due day and, on the same day, by name, so the order is the same on every run instead of "broken arbitrarily".

## Top-k with a small heap

To find the k largest of n values, you could sort everything: O(n log n). A heap does better when k is small:

1. Keep a **min**-heap of at most k elements: the best k so far, with the smallest of them on top.
2. For each new value, if the heap has fewer than k elements, add it. Otherwise, if the value beats the top, poll the
   top and add the value.
3. At the end the heap holds the k largest.

Each value costs at most O(log k), so the total is O(n log k) time and O(k) space, and it works on a stream you can
read only once. A min-heap is used for the k largest because the element to throw out is the smallest of the best.

Line 5 finds the top 3 of 100,000 random scores. The size-3 heap made 100,075 comparisons, about one per value. Sorting
the whole list with `List.sort` made 1,534,855. Both found the same three scores.

## Common mistakes

- Expecting `System.out.println(pq)` or a for-each loop to show the elements in priority order.
- Using a max-heap for the k largest, which then needs all n elements in the heap: O(n log n) and O(n) space.
- Calling `remove(Object)` or `contains` often on a large `PriorityQueue`; both are linear.
- Relying on the order of tied elements. Add a tie-breaker to the comparator when the order matters.
- Changing a field the comparator uses while the element is in the queue. The heap does not notice; remove the
  element, change it, and add it again.
- Building a heap from a known collection with n adds instead of `new PriorityQueue<>(collection)`.

## Worked example

`Heaps.java` builds `MinHeap<E>` with counted comparisons, compares adding one by one with heapify, shows
`PriorityQueue`'s print order against its poll order, uses comparators for a max-heap and for tasks, finds the top 3 of
100,000 scores, and checks `null` and `contains`.

```java
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.PriorityQueue;
import java.util.Random;

public class Heaps {
    // A binary min-heap in an array: the children of index i are 2i + 1 and 2i + 2, and no child is smaller than its parent.
    static final class MinHeap<E> {
        private Object[] es = new Object[8];
        private int size;
        private final Comparator<? super E> cmp;
        long compares;

        MinHeap(Comparator<? super E> cmp) { this.cmp = cmp; }

        @SuppressWarnings("unchecked")
        private E at(int i) { return (E) es[i]; }

        private boolean less(int i, int j) { compares++; return cmp.compare(at(i), at(j)) < 0; }

        private void swap(int i, int j) { Object t = es[i]; es[i] = es[j]; es[j] = t; }

        int size() { return size; }

        E peek() { return size == 0 ? null : at(0); }   // O(1)

        void add(E e) {                                  // O(log n): append, then sift up
            if (e == null) throw new NullPointerException();
            if (size == es.length) es = Arrays.copyOf(es, size * 2);
            es[size] = e;
            int i = size++;
            while (i > 0) {
                int parent = (i - 1) / 2;
                if (!less(i, parent)) break;
                swap(i, parent);
                i = parent;
            }
        }

        E poll() {                                       // O(log n): move the last element to the root, then sift down
            if (size == 0) return null;
            E top = at(0);
            es[0] = es[--size];
            es[size] = null;
            siftDown(0);
            return top;
        }

        private void siftDown(int i) {
            while (true) {
                int left = 2 * i + 1, right = left + 1, smallest = i;
                if (left < size && less(left, smallest)) smallest = left;
                if (right < size && less(right, smallest)) smallest = right;
                if (smallest == i) return;
                swap(i, smallest);
                i = smallest;
            }
        }

        static <E> MinHeap<E> heapify(List<E> items, Comparator<? super E> cmp) {   // O(n): sift down from the last parent
            MinHeap<E> h = new MinHeap<>(cmp);
            h.es = items.toArray(new Object[Math.max(8, items.size())]);
            h.size = items.size();
            for (int i = h.size / 2 - 1; i >= 0; i--) h.siftDown(i);
            return h;
        }

        String layout() { return Arrays.toString(Arrays.copyOf(es, size)); }
    }

    record Task(String learner, int dueDay) { }

    public static void main(String[] args) {
        MinHeap<Integer> heap = new MinHeap<>(Comparator.naturalOrder());
        for (int score : new int[] {72, 88, 65, 91, 80, 58, 77}) heap.add(score);
        String layout = heap.layout();
        List<Integer> polled = new ArrayList<>();
        while (heap.size() > 0) polled.add(heap.poll());
        System.out.println("1 array after 7 adds " + layout + ", polled in order " + polled);

        Random random = new Random(11);
        List<Integer> data = new ArrayList<>();
        for (int i = 0; i < 1_023; i++) data.add(random.nextInt(100_000));
        List<Integer> descending = new ArrayList<>();
        for (int i = 1_023; i >= 1; i--) descending.add(i);       // every add must sift all the way to the root
        StringBuilder line = new StringBuilder("2 compares to build a heap of 1,023:");
        for (List<Integer> input : List.of(data, descending)) {
            MinHeap<Integer> oneByOne = new MinHeap<>(Comparator.naturalOrder());
            for (int x : input) oneByOne.add(x);
            MinHeap<Integer> built = MinHeap.heapify(input, Comparator.naturalOrder());
            line.append(String.format(Locale.ROOT, " %s %,d one by one, %,d with heapify;",
                    input == data ? "random" : "descending", oneByOne.compares, built.compares));
        }
        System.out.println(line.substring(0, line.length() - 1));

        PriorityQueue<Integer> pq = new PriorityQueue<>(List.of(72, 88, 65, 91, 80, 58, 77));
        List<Integer> drained = new ArrayList<>();
        PriorityQueue<Integer> copy = new PriorityQueue<>(pq);
        while (!copy.isEmpty()) drained.add(copy.poll());
        System.out.println("3 PriorityQueue prints " + pq + ", peek " + pq.peek() + ", poll order " + drained);

        PriorityQueue<Integer> maxFirst = new PriorityQueue<>(Comparator.reverseOrder());
        maxFirst.addAll(List.of(72, 88, 65, 91));
        PriorityQueue<Task> due = new PriorityQueue<>(Comparator.comparingInt(Task::dueDay).thenComparing(Task::learner));
        due.addAll(List.of(new Task("dev", 3), new Task("asha", 5), new Task("ben", 3), new Task("chen", 1)));
        List<String> order = new ArrayList<>();
        while (!due.isEmpty()) { Task t = due.poll(); order.add(t.learner() + "@" + t.dueDay()); }
        System.out.println("4 reverseOrder peek " + maxFirst.peek() + "; tasks by due day, then name: " + order);

        int k = 3;
        List<Integer> scores = new ArrayList<>();
        for (int i = 0; i < 100_000; i++) scores.add(random.nextInt(1_000_000));
        long[] topCompares = {0};
        PriorityQueue<Integer> top = new PriorityQueue<>((a, b) -> { topCompares[0]++; return Integer.compare(a, b); });
        for (int s : scores) {
            if (top.size() < k) top.add(s);
            else if (top.comparator().compare(s, top.peek()) > 0) { top.poll(); top.add(s); }   // keep the k largest; the smallest of them is on top
        }
        List<Integer> best = new ArrayList<>(top);
        best.sort(Comparator.reverseOrder());
        List<Integer> sorted = new ArrayList<>(scores);
        long[] sortCompares = {0};
        sorted.sort((a, b) -> { sortCompares[0]++; return Integer.compare(b, a); });
        System.out.printf(Locale.ROOT, "5 top %d of 100,000: %s with a size-%d heap (%,d compares), %s by sorting (%,d compares)%n",
                k, best, k, topCompares[0], sorted.subList(0, k), sortCompares[0]);

        String nullAdd;
        try { pq.add(null); nullAdd = "accepted"; } catch (NullPointerException e) { nullAdd = "NullPointerException"; }
        System.out.println("6 PriorityQueue.add(null): " + nullAdd + "; contains(91) " + pq.contains(91) + " (a linear scan)");
    }
}
```

Output (JDK 25; the same on JDK 21):

```text
1 array after 7 adds [58, 80, 65, 91, 88, 72, 77], polled in order [58, 65, 72, 77, 80, 88, 91]
2 compares to build a heap of 1,023: random 2,317 one by one, 1,938 with heapify; descending 8,194 one by one, 2,026 with heapify
3 PriorityQueue prints [58, 80, 65, 91, 88, 72, 77], peek 58, poll order [58, 65, 72, 77, 80, 88, 91]
4 reverseOrder peek 91; tasks by due day, then name: [chen@1, ben@3, dev@3, asha@5]
5 top 3 of 100,000: [999998, 999994, 999974] with a size-3 heap (100,075 compares), [999998, 999994, 999974] by sorting (1,534,855 compares)
6 PriorityQueue.add(null): NullPointerException; contains(91) true (a linear scan)
```

What to notice:

- **Line 1:** the array is a valid heap but not sorted; polling returns sorted order.
- **Line 2:** heapify beats n adds, and by four times on descending input.
- **Line 3:** `PriorityQueue` prints its array order; `peek` and `poll` follow priority.
- **Line 4:** `reverseOrder` makes a max-heap; the tie-breaker puts ben before dev on day 3.
- **Line 5:** a heap of 3 made about one comparison per score; sorting all 100,000 made about 15 per score.
- **Line 6:** `null` is rejected, and `contains` works but scans the whole array.

## Practice and self-review

1. Add `remove(int index)` to `MinHeap`: move the last element into the gap, then sift it up or down as needed.
2. Turn `MinHeap` into an in-place heap sort of an `int[]` with O(1) extra space.
3. Keep a running median of a stream of scores with two heaps: a max-heap for the lower half and a min-heap for the
   upper half.
4. The Practice room exercise for this lesson asks you to merge k sorted lists of completion times with a
   `PriorityQueue`.

Self-review: why does the top-k pattern use a min-heap to find the k largest values?

## References

- [PriorityQueue (JDK 25 API, since 1.5): unbounded, least element at the head, ties arbitrary, no nulls, unordered iterator, O(log n) offer and poll](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/PriorityQueue.html)
- [PriorityQueue.java in JDK 25 (array layout, siftUp and siftDown, heapify due to Floyd, O(size))](https://github.com/openjdk/jdk/blob/jdk-25-ga/src/java.base/share/classes/java/util/PriorityQueue.java)
- [PriorityBlockingQueue (JDK 25 API)](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/concurrent/PriorityBlockingQueue.html)
- [Comparator (JDK 25 API): reverseOrder, comparingInt, thenComparing](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/Comparator.html)
