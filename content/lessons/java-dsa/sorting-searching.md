**Baseline:** Java 25; everything here also works on Java 21. **Prerequisites:** "Graphs, part 2: topological sort,
cycle detection, and shortest paths with Dijkstra" in this topic.

## What you will learn

- Three classic sorts (insertion sort, merge sort and quicksort), what each costs, and the inputs that make them fast or
  slow.
- What a **stable** sort is, and why sorting by one key and then another depends on it.
- What `Arrays.sort`, `List.sort` and `Collections.sort` actually do for primitives and for objects, and why a broken
  comparator can make them throw.
- Binary search: the contract of `Arrays.binarySearch`, a lower-bound search you can write without off-by-one
  errors, and the overflow bug in `(lo + hi) / 2`.

Where this shows up: every list page that is sorted by a column, ranking learners, deduplicating sorted data, finding
the right price band or time slot, and code reviews that catch a comparator which "works on my machine". Interviews
ask you to name and compare sorts, explain stability, and write a correct binary search.

## Three classic sorts

You will almost never write a sort at work, but knowing how the classics behave explains what the library does and
why inputs matter. The worked example counts the comparisons each makes on 2,000 random numbers and on the same numbers
already sorted (line 1).

- **Insertion sort** grows a sorted prefix: take the next element and slide it left until it fits. Worst case O(n²)
  (962,811 comparisons on random input, about n²/4), but on sorted input each element needs one comparison: 1,999.
  It is in place and stable, and very fast on small or nearly sorted arrays, which is why the JDK's own quicksort hands
  small ranges to insertion sort (in the JDK 25 source, ranges of up to 44 or 65 elements, depending on the case).
- **Merge sort** sorts each half, then merges the two sorted halves by repeatedly taking the smaller front element.
  O(n log n) on every input (19,432 and 10,864 comparisons here) and stable, but this simple version needs O(n) extra
  space for the halves.
- **Quicksort** picks a **pivot**, moves smaller elements before it and larger ones after it, then sorts both sides.
  O(n log n) on average and in place, but with the last element as pivot, sorted input puts every element on one side:
  1,995,876 comparisons, about n²/2. Real implementations choose pivots more carefully to avoid this.

```mermaid
flowchart TD
    accTitle: Merge sort on four numbers
    accDescr: The list 38, 12, 55, 7 is split into 38, 12 and 55, 7. Each half is split into single elements, which are already sorted. Merging 38 and 12 gives 12, 38. Merging 55 and 7 gives 7, 55. Merging those two sorted halves gives 7, 12, 38, 55.
    A["[38, 12, 55, 7]"] --> B["[38, 12]"]
    A --> C["[55, 7]"]
    B --> D["merge: [12, 38]"]
    C --> E["merge: [7, 55]"]
    D --> F["merge: [7, 12, 38, 55]"]
    E --> F
```

## Stability

A sort is **stable** if elements that compare equal keep their original relative order. With numbers you cannot see
the difference. With records you can: sort learners by name, then sort that list by score, and a stable sort leaves
learners with the same score in name order. Line 2 does exactly that:
`[asha 92, ben 92, chen 80, dev 80, esi 75]`. An unstable sort could put ben before asha.

In the worked example, merge sort is stable because, on a tie, it takes from the left half first. Insertion sort is
stable because it only moves an element past strictly larger ones. Quicksort, as written, is not stable: its swaps can
jump equal elements over each other.

For several keys in one pass, a combined comparator is usually clearer:
`Comparator.comparingInt(Learner::score).reversed().thenComparing(Learner::name)`.

## What the JDK uses

The `Arrays` documentation states the algorithm for each kind of array:

- **Primitives** (`int[]`, `double[]` and so on): `Arrays.sort` is "a Dual-Pivot Quicksort", which "offers O(n log(n))
  performance on all data sets". Stability does not matter for primitives, because equal values cannot be told apart.
- **Objects** (`Object[]`, `T[]` with a comparator): "This sort is guaranteed to be stable". The implementation note
  describes "a stable, adaptive, iterative mergesort" adapted from Tim Peters's list sort for Python (TimSort). It
  "requires far fewer than n lg(n) comparisons when the input array is partially sorted" and, if the input is nearly
  sorted, "approximately n comparisons". It may need up to n/2 references of temporary storage.
- **Lists:** `List.sort(comparator)` is stable ("this method must not reorder equal elements"). Its default
  implementation copies the list into an array, sorts the array, and writes the elements back; in the JDK 25 source `ArrayList`
  overrides it and calls `Arrays.sort` on its own backing array, and `Collections.sort(list)` calls `list.sort(null)`. The list must be
  modifiable, so `List.of(...)` cannot be sorted in place.
- `Arrays.parallelSort` (since Java 1.8) splits large arrays across threads; its object versions are also stable.

**Broken comparators.** The object sorts may throw `IllegalArgumentException` if they detect that the ordering
"violate[s] the Comparable contract". The contract requires, among other things, that `compare(a, b)` and
`compare(b, a)` have opposite signs, which means `compare(a, a)` must be 0. Line 3 sorts 1,000 small numbers with a
comparator that never returns 0, and the sort throws "Comparison method violates its general contract!". It is
"optional", so a broken comparator can also silently produce a wrong order. A comparator built with
`Comparator.comparing...` methods, or `Integer.compare`, avoids the common mistakes (including subtracting two `int`
values, which can overflow).

## Binary search

Binary search finds a value in a **sorted** array by halving the range that can hold it: O(log n), about 20 steps for a
million elements.

`Arrays.binarySearch(array, key)` returns:

- the index of the key if it is present; with duplicates, "there is no guarantee which one will be found". Line 4 finds
  61 at index 3, not the first 61 at index 1.
- otherwise `-(insertion point) - 1`, where the insertion point is "the index of the first element greater than the
  key". For 75 it returns -6, so 75 belongs at index 5. The `- 1` makes the result negative even when the insertion
  point is 0.

On an unsorted array "the results are undefined": line 5 searches for 55 in an unsorted array that contains it and gets
-1, "not found". Sort first, or do not use binary search.

To avoid off-by-one errors, write searches around a clear **invariant**. The worked example's `lowerBound` returns the
first index whose value is at least the key:

- The answer is always in `[lo, hi]`, starting with `lo = 0` and `hi = a.length` (the length itself means "after
  everything").
- If `a[mid] < key`, the answer is to the right of `mid`: `lo = mid + 1`. Otherwise `mid` itself may be the answer:
  `hi = mid`.
- The loop runs while `lo < hi`, and each step shrinks the range, so it ends with `lo == hi`, the answer.

`lowerBound(61)` is 1, the first 61, and `lowerBound(100)` is 7, the length: everything is smaller.

**Overflow.** `(lo + hi) / 2` is wrong when `lo + hi` exceeds `Integer.MAX_VALUE`: line 6 gets -397,483,648 for a
midpoint between 1.5 and 2 billion. Use `(lo + hi) >>> 1` (an unsigned shift, which the JDK's own `binarySearch` uses)
or `lo + (hi - lo) / 2`.

## Common mistakes

- Sorting with a comparator that subtracts `int`s, never returns 0, or is inconsistent between calls.
- Assuming the sort of `int[]` is stable "because merge sort is", or caring about stability for primitives.
- Sorting the same list again and again instead of keeping it sorted, or using a `TreeMap`.
- Calling `binarySearch` on unsorted data, or expecting it to find the first of several equal values.
- Reading a negative `binarySearch` result as an index instead of converting it with `-result - 1`.
- A search loop whose bounds do not shrink on every step, which runs forever.

## Worked example

`SortSearch.java` implements the three classic sorts with comparison counts and checks each against `Arrays.sort`,
sorts learners stably by two keys, triggers the contract check with a broken comparator, and compares
`Arrays.binarySearch` with a hand-written lower bound.

```java
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Random;

public class SortSearch {
    static long compares;

    static boolean less(int a, int b) { compares++; return a < b; }

    // Insertion sort: grow a sorted prefix, sliding each new element left. O(n²) worst, O(n) on sorted input; stable; in place.
    static void insertionSort(int[] a) {
        for (int i = 1; i < a.length; i++) {
            int x = a[i], j = i - 1;
            while (j >= 0 && less(x, a[j])) { a[j + 1] = a[j]; j--; }
            a[j + 1] = x;
        }
    }

    // Merge sort: sort each half, then merge. O(n log n) always; stable; O(n) extra space.
    static void mergeSort(int[] a) {
        if (a.length < 2) return;
        int[] left = Arrays.copyOfRange(a, 0, a.length / 2), right = Arrays.copyOfRange(a, a.length / 2, a.length);
        mergeSort(left);
        mergeSort(right);
        int i = 0, j = 0, k = 0;
        while (i < left.length && j < right.length) a[k++] = less(right[j], left[i]) ? right[j++] : left[i++];   // ties take the left: stable
        while (i < left.length) a[k++] = left[i++];
        while (j < right.length) a[k++] = right[j++];
    }

    // Quicksort with the last element as pivot. O(n log n) on average, O(n²) when the pivot is always the largest; in place; not stable.
    static void quickSort(int[] a, int lo, int hi) {
        if (lo >= hi) return;
        int pivot = a[hi], p = lo;
        for (int i = lo; i < hi; i++) if (less(a[i], pivot)) { int t = a[i]; a[i] = a[p]; a[p] = t; p++; }
        int t = a[p]; a[p] = a[hi]; a[hi] = t;
        quickSort(a, lo, p - 1);
        quickSort(a, p + 1, hi);
    }

    // Binary search for the first index whose value is >= key (the insertion point). O(log n).
    static int lowerBound(int[] a, int key) {
        int lo = 0, hi = a.length;                       // the answer is in [lo, hi]; hi = a.length means "after everything"
        while (lo < hi) {
            int mid = (lo + hi) >>> 1;                   // no overflow, unlike (lo + hi) / 2
            if (a[mid] < key) lo = mid + 1; else hi = mid;
        }
        return lo;
    }

    record Learner(String name, int score) { }

    public static void main(String[] args) {
        int n = 2_000;
        Random random = new Random(3);
        int[] shuffled = random.ints(n, 0, 1_000_000).toArray(), sorted = shuffled.clone();
        Arrays.sort(sorted);
        System.out.println("1 compares for n = 2,000:");
        for (String name : List.of("insertion", "merge", "quick")) {
            StringBuilder row = new StringBuilder(String.format("  %-9s", name));
            for (int[] input : List.of(shuffled, sorted)) {
                int[] a = input.clone();
                compares = 0;
                switch (name) {
                    case "insertion" -> insertionSort(a);
                    case "merge" -> mergeSort(a);
                    default -> quickSort(a, 0, a.length - 1);
                }
                if (!Arrays.equals(a, sorted)) throw new AssertionError(name);
                row.append(String.format(Locale.ROOT, " %s %,d", input == shuffled ? "random" : "sorted", compares));
            }
            System.out.println(row);
        }

        List<Learner> learners = new ArrayList<>(List.of(new Learner("dev", 80), new Learner("asha", 92),
                new Learner("chen", 80), new Learner("ben", 92), new Learner("esi", 75)));
        learners.sort(Comparator.comparing(Learner::name));
        learners.sort(Comparator.comparingInt(Learner::score).reversed());   // stable: equal scores stay in name order
        System.out.println("2 by score, ties still by name: " + learners.stream().map(l -> l.name() + " " + l.score()).toList());

        List<Integer> many = new ArrayList<>();
        Random r = new Random(5);
        for (int i = 0; i < 1_000; i++) many.add(r.nextInt(10));
        Comparator<Integer> broken = (a, b) -> a < b ? -1 : 1;   // never returns 0, so compare(x, x) and compare(y, x) disagree
        String result;
        try {
            many.sort(broken);
            result = "sorted without complaint";
        } catch (IllegalArgumentException e) {
            result = "IllegalArgumentException: " + e.getMessage();
        }
        System.out.println("3 a comparator that never returns 0: " + result);

        int[] scores = {55, 61, 61, 61, 70, 88, 92};
        System.out.println("4 Arrays.binarySearch in " + Arrays.toString(scores) + ": 70 -> " + Arrays.binarySearch(scores, 70)
                + ", 75 -> " + Arrays.binarySearch(scores, 75) + " (insertion point " + (-Arrays.binarySearch(scores, 75) - 1) + ")"
                + ", 61 -> " + Arrays.binarySearch(scores, 61) + "; lowerBound(61) " + lowerBound(scores, 61)
                + ", lowerBound(100) " + lowerBound(scores, 100));

        int[] unsorted = {70, 55, 92, 61, 88};
        System.out.println("5 binarySearch for 55 in the unsorted " + Arrays.toString(unsorted) + ": " + Arrays.binarySearch(unsorted, 55));

        int lo = 1_500_000_000, hi = 2_000_000_000;
        System.out.printf(Locale.ROOT, "6 lo %,d, hi %,d: (lo + hi) / 2 = %,d, (lo + hi) >>> 1 = %,d%n", lo, hi, (lo + hi) / 2, (lo + hi) >>> 1);
    }
}
```

Output (JDK 25; the same on JDK 21):

```text
1 compares for n = 2,000:
  insertion random 962,811 sorted 1,999
  merge     random 19,432 sorted 10,864
  quick     random 24,471 sorted 1,995,876
2 by score, ties still by name: [asha 92, ben 92, chen 80, dev 80, esi 75]
3 a comparator that never returns 0: IllegalArgumentException: Comparison method violates its general contract!
4 Arrays.binarySearch in [55, 61, 61, 61, 70, 88, 92]: 70 -> 4, 75 -> -6 (insertion point 5), 61 -> 3; lowerBound(61) 1, lowerBound(100) 7
5 binarySearch for 55 in the unsorted [70, 55, 92, 61, 88]: -1
6 lo 1,500,000,000, hi 2,000,000,000: (lo + hi) / 2 = -397,483,648, (lo + hi) >>> 1 = 1,750,000,000
```

What to notice:

- **Line 1:** insertion sort is the slowest on random input and the fastest on sorted input; quicksort with a naive
  pivot is the opposite.
- **Line 2:** the second, stable sort kept the first sort's name order for equal scores.
- **Line 3:** the library caught the broken comparator.
- **Line 4:** a hit, a miss with its insertion point, and a duplicate found at index 3, not 1.
- **Line 5:** an unsorted array gives a wrong answer, not an exception.
- **Line 6:** the overflowing midpoint is negative.

## Practice and self-review

1. Add `upperBound` (the first index whose value is greater than the key) and use it with `lowerBound` to count how
   many times 61 appears.
2. Change `quickSort` to pick the middle element as the pivot and count comparisons on the sorted input again.
3. Sort 1,000 `Learner` records by score with `Arrays.sort` on an array and with `List.sort`, and confirm both keep
   name order for ties.
4. The Practice room exercise for this lesson asks you to sort a million scores from 0 to 100 with counting sort, in
   O(n + k).

Self-review: why does sorting by name and then by score with a stable sort give "by score, then by name"?

## References

- [Arrays (JDK 25 API): sort for primitives (Dual-Pivot Quicksort) and objects (stable, TimSort), parallelSort, binarySearch return value](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/Arrays.html)
- [List.sort (JDK 25 API): stable; default implementation](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/List.html#sort(java.util.Comparator))
- [Collections.sort (JDK 25 API)](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/Collections.html#sort(java.util.List))
- [Comparator (JDK 25 API): the compare contract](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/Comparator.html#compare(T,T))
- [Arrays.java, DualPivotQuicksort.java and Collections.java in JDK 25 (the (low + high) >>> 1 midpoint, insertion-sort thresholds, Collections.sort calling List.sort)](https://github.com/openjdk/jdk/tree/jdk-25-ga/src/java.base/share/classes/java/util)
