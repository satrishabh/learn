**Baseline:** Java 25; everything here also works on Java 21. **Prerequisites:** "Collections: choosing List, Set,
Map and Deque, equality and immutability" in the Java topic.

## What you will learn

- What Big-O describes, and the handful of growth rates you meet in practice.
- How to see growth for yourself by **counting** the work a method does, not only timing it.
- Amortised cost: why adding to an `ArrayList` is cheap on average even though it sometimes copies everything.
- How to time Java code without fooling yourself (warm-up, repeats, using the result), and when to reach for JMH.

This topic builds the classic data structures by hand and then matches each one to the JDK class you would use at
work. Every lesson states the cost of each operation, so this first lesson is about what "cost" means.

Where this shows up: a page that is fast with 50 test learners and times out with 50,000 real ones, a review comment
saying "this is O(n²)", and every coding interview, which asks for the complexity of your solution.

## What Big-O describes

Big-O describes how the work grows as the input grows, ignoring constant factors. If a method does about `3n + 20`
steps, it is O(n): double `n` and the work roughly doubles. If it does about `n²/2` steps, it is O(n²): double `n` and
the work goes up four times.

| Growth | Name | Typical code | Doubling n multiplies the work by |
|---|---|---|---|
| O(1) | constant | array index, `HashMap.get` (expected) | 1 |
| O(log n) | logarithmic | binary search, `TreeMap.get` | a little more than 1 |
| O(n) | linear | one loop over the input | 2 |
| O(n log n) | linearithmic | `Arrays.sort` on `int[]` | a little more than 2 |
| O(n²) | quadratic | a loop inside a loop over the same input | 4 |
| O(2ⁿ) | exponential | trying every subset | squares it |

Three refinements matter:

- **Worst, average and best case.** A duplicate check can stop at the first match (best case) or scan everything
  when there is none (worst case). Big-O on its own usually means the worst case; say which one you mean.
- **Expected time.** `HashSet` offers "constant time performance for the basic operations (add, remove, contains and
  size), assuming the hash function disperses the elements properly", in the words of its documentation. That is an
  expected cost, not a guarantee for every input.
- **Space.** Memory grows too. The `HashSet` solution below is O(n) time but also O(n) extra space; the nested loop
  uses O(1) extra space.

## Count the work

Timing tells you how long one run took on one machine. Counting tells you how the work grows, and gives the same
number every time. The worked example adds a counter to the innermost step of three ways to check whether a list of
learner ids has a duplicate:

- **Nested loop:** compare every pair. With no duplicate that is `n(n-1)/2` comparisons: O(n²) time, O(1) space.
- **Sort, then compare neighbours:** `Arrays.sort` on an `int[]` is a Dual-Pivot Quicksort that "offers O(n log(n))
  performance on all data sets", according to its documentation. Then one pass: O(n log n) time, O(n) space for the
  copy.
- **Hash set:** add each id; `add` returns `false` if it was already there. O(n) expected time, O(n) space.

Line 1 of the worked example shows the counts. Each time `n` doubles, the nested loop's comparisons go up four
times (499,500, then 1,999,000, then 7,998,000) and the hash set's lookups double:

```mermaid
xychart-beta
    accTitle: Steps to check n ids for a duplicate
    accDescr: For n equal to 1,000, 2,000 and 4,000, the nested loop needs 499.5, 1,999 and 7,998 thousand comparisons, growing four times with each doubling. The hash set needs 1, 2 and 4 thousand lookups, growing two times.
    title "Steps to check n ids for a duplicate (thousands)"
    x-axis "n" [1000, 2000, 4000]
    y-axis "thousands of steps" 0 --> 8000
    bar [499.5, 1999, 7998]
    line [1, 2, 4]
```

The bars are the nested loop; the line along the bottom is the hash set. At n = 4,000 the difference is already
2,000 times, and it keeps growing with `n`.

## Amortised cost: the growable array

An array has a fixed length. A growable array (what `ArrayList` is inside) keeps a bigger array than it needs and,
when it is full, copies everything into a new, larger one. One `add` can therefore copy every element. What matters
is the total over many adds, divided by the number of adds: the **amortised** cost.

How much bigger the new array is decides everything. Line 3 of the worked example counts the copies:

- **Grow by one slot:** every add after the first copies the whole array: 0 + 1 + 2 + ... + (n - 1), which is
  `n(n-1)/2`. For 50,000 adds that is 1,249,975,000 copies: O(n²) in total, O(n) per add.
- **Double:** copies happen at sizes 1, 2, 4, 8 and so on, and add up to less than 2n. For 50,000 adds that is 65,535
  copies: O(n) in total, **O(1) amortised per add**.

```mermaid
flowchart LR
    accTitle: A growable array that doubles
    accDescr: Adding to a full array of capacity 4 copies the 4 elements into a new array of capacity 8 and then stores the new element. The next three adds only store their element, because there is room. The copies are rare and get rarer as the array grows.
    A["capacity 4, full<br/>[a b c d]"] -->|"add e: copy 4, then store"| B["capacity 8<br/>[a b c d e _ _ _]"]
    B -->|"add f, g, h: store only"| C["capacity 8, full<br/>[a b c d e f g h]"]
    C -->|"add i: copy 8, then store"| D["capacity 16"]
```

`ArrayList`'s documentation promises the result, not the method: "adding n elements requires O(n) time", and "the
details of the growth policy are not specified beyond the fact that adding an element has constant amortized time
cost". In the JDK 25 source, the preferred growth is half the old capacity (`oldCapacity >> 1`), so the array grows
by about 1.5 times. Any constant factor above 1 gives O(1) amortised adds. Growing by a fixed number of slots does
not. If you know the final size, `new ArrayList<>(expectedSize)` or `ensureCapacity` avoids the copies altogether.

## Timing code honestly

Counting shows growth. Sometimes you need real times too, and the JVM makes naive timing misleading:

- **Use `System.nanoTime()`** for elapsed time. Its documentation says it "can only be used to measure elapsed time
  and is not related to any other notion of system or wall-clock time". `currentTimeMillis` is wall-clock time, and its
  documentation warns that its granularity depends on the operating system.
- **Warm up.** The JVM starts by interpreting code and compiles hot methods later. Line 4 of the worked example times
  the very first run of the nested loop, and line 5 times it after five warm-up runs; on the machine this was written
  on, the first run took 183.3 ms and later runs 98.3 ms.
- **Repeat and take the median.** One run includes whatever else the machine was doing; the median of several is
  steadier than one run or the average.
- **Use the result.** JMH's samples call dead-code elimination "the downfall of many benchmarks": a compiler can
  drop a computation whose result is never used. The example
  stores every result in an array and prints it.
- **Compare like with like:** the same input, the same JVM, one change at a time.

For anything more serious, use **JMH**, the Java Microbenchmark Harness from OpenJDK: "a Java harness for building,
running, and analysing nano/micro/milli/macro benchmarks". It handles warm-up, forking fresh JVMs and keeping
results alive, which hand-written loops get wrong. Since JDK 12 (JEP 230), the JDK's own source includes a suite of
JMH microbenchmarks. The JVM topic's "Performance lab: JFR, GC logs and memory
budgets" asks you to compare a JMH benchmark with a stopwatch loop.

Times are still useful for a sanity check. In line 5, at n = 20,000, the nested loop took about 98 ms and the hash
set about 2 ms on this machine. The exact numbers will differ on yours; the gap will not.

## Common mistakes

- Judging an algorithm by timing one small input. At n = 100 almost everything is fast.
- Calling a method O(n) because it has one loop, when the loop body calls something O(n) (`list.contains`,
  `list.remove(0)`, `String +=` in a loop).
- Forgetting space: a `HashSet` of every id is O(n) memory.
- Saying `HashMap.get` is O(1) without "expected": many colliding keys make it slower.
- Timing the first run, timing once, or timing code whose result is thrown away.
- Growing an array by a fixed amount, which turns n adds into O(n²) copies.

## Worked example

`MeasuredComplexity.java` counts the steps of three duplicate checks, counts the copies made by two growable
arrays, and times the duplicate checks after a warm-up.

```java
import java.util.Arrays;
import java.util.HashSet;
import java.util.Locale;
import java.util.Random;
import java.util.Set;

public class MeasuredComplexity {
    static long steps;                                   // how many times the inner work ran

    // O(n²): compare every pair of learner ids.
    static boolean hasDuplicateNested(int[] ids) {
        for (int i = 0; i < ids.length; i++) {
            for (int j = i + 1; j < ids.length; j++) {
                steps++;
                if (ids[i] == ids[j]) return true;
            }
        }
        return false;
    }

    // O(n log n): sort a copy, then compare neighbours.
    static boolean hasDuplicateSorted(int[] ids) {
        int[] copy = ids.clone();
        Arrays.sort(copy);
        for (int i = 1; i < copy.length; i++) {
            if (copy[i] == copy[i - 1]) return true;
        }
        return false;
    }

    // O(n) expected: remember every id seen so far.
    static boolean hasDuplicateSet(int[] ids) {
        Set<Integer> seen = new HashSet<>();
        for (int id : ids) {
            steps++;
            if (!seen.add(id)) return true;
        }
        return false;
    }

    // A growable array of ints that either doubles or grows by one slot when it is full.
    static final class GrowableArray {
        private int[] data = new int[1];
        private int size;
        private final boolean doubling;
        long copies;                                      // elements copied into bigger arrays

        GrowableArray(boolean doubling) { this.doubling = doubling; }

        void add(int value) {
            if (size == data.length) {
                int newCapacity = doubling ? data.length * 2 : data.length + 1;
                data = Arrays.copyOf(data, newCapacity);
                copies += size;
            }
            data[size++] = value;
        }
    }

    static int[] distinctIds(int n, long seed) {         // 0..n-1 in a random order: no duplicates
        int[] ids = new int[n];
        for (int i = 0; i < n; i++) ids[i] = i;
        Random r = new Random(seed);
        for (int i = n - 1; i > 0; i--) {
            int j = r.nextInt(i + 1);
            int t = ids[i]; ids[i] = ids[j]; ids[j] = t;
        }
        return ids;
    }

    static double medianMillis(Runnable task, int runs) {
        double[] ms = new double[runs];
        for (int i = 0; i < runs; i++) {
            long start = System.nanoTime();
            task.run();
            ms[i] = (System.nanoTime() - start) / 1e6;
        }
        Arrays.sort(ms);
        return ms[runs / 2];
    }

    public static void main(String[] args) {
        System.out.println("1 counted steps, no duplicates:");
        for (int n : new int[] {1_000, 2_000, 4_000}) {
            int[] ids = distinctIds(n, 1);
            steps = 0;
            hasDuplicateNested(ids);
            long nested = steps;
            steps = 0;
            hasDuplicateSet(ids);
            System.out.printf(Locale.ROOT, "  n=%,d: nested loop %,d comparisons, hash set %,d lookups%n", n, nested, steps);
        }

        int[] withDuplicate = {7, 3, 9, 3, 5};
        steps = 0;
        boolean found = hasDuplicateNested(withDuplicate);
        System.out.println("2 [7, 3, 9, 3, 5]: duplicate " + found + " after " + steps + " comparisons (it stops at the first match)");

        System.out.println("3 growing an array to n elements:");
        for (int n : new int[] {1_000, 50_000}) {
            GrowableArray doubling = new GrowableArray(true), plusOne = new GrowableArray(false);
            for (int i = 0; i < n; i++) { doubling.add(i); plusOne.add(i); }
            System.out.printf(Locale.ROOT, "  n=%,d: doubling copied %,d elements, growing by one copied %,d%n",
                    n, doubling.copies, plusOne.copies);
        }

        int[] big = distinctIds(20_000, 2);
        boolean[] sink = new boolean[3];                 // use every result, so no call can be skipped
        System.out.printf(Locale.ROOT, "4 first run of the nested loop: %.1f ms%n",
                medianMillis(() -> sink[0] = hasDuplicateNested(big), 1));
        for (int i = 0; i < 5; i++) hasDuplicateNested(big);   // warm-up: let the JIT compile the methods
        double nested = medianMillis(() -> sink[0] = hasDuplicateNested(big), 5);
        double sorted = medianMillis(() -> sink[1] = hasDuplicateSorted(big), 5);
        double set = medianMillis(() -> sink[2] = hasDuplicateSet(big), 5);
        System.out.printf(Locale.ROOT, "5 n=20,000, median of 5 after warm-up: nested %.1f ms, sorted %.2f ms, hash set %.2f ms%n",
                nested, sorted, set);
        System.out.println("6 results used: " + Arrays.toString(sink));
    }
}
```

Output (JDK 25). Lines 4 and 5 are timings, so they change from run to run:

```text
1 counted steps, no duplicates:
  n=1,000: nested loop 499,500 comparisons, hash set 1,000 lookups
  n=2,000: nested loop 1,999,000 comparisons, hash set 2,000 lookups
  n=4,000: nested loop 7,998,000 comparisons, hash set 4,000 lookups
2 [7, 3, 9, 3, 5]: duplicate true after 6 comparisons (it stops at the first match)
3 growing an array to n elements:
  n=1,000: doubling copied 1,023 elements, growing by one copied 499,500
  n=50,000: doubling copied 65,535 elements, growing by one copied 1,249,975,000
4 first run of the nested loop: <varies; 183.3 ms when this was written>
5 n=20,000, median of 5 after warm-up: <varies; nested 98.3 ms, sorted 2.60 ms, hash set 2.10 ms when this was written>
6 results used: [false, false, false]
```

What to notice:

- **Line 1:** 499,500 = 1,000 × 999 / 2. Doubling `n` multiplies the nested loop's comparisons by 4 and the hash
  set's lookups by 2.
- **Line 2:** with a duplicate, the nested loop stops at the first match: 6 comparisons, not 10. Big-O usually
  describes the worst case, when there is no match.
- **Line 3:** doubling copied 65,535 elements for 50,000 adds, fewer than 2 per add. Growing by one copied
  1,249,975,000.
- **Lines 4 and 5:** the first run is slower than the warmed-up median. After warm-up the hash set beats the nested
  loop by far, and sorting is in the same range as the hash set.
- **Line 6:** the results were used, so no call could be skipped.

## Practice and self-review

1. Add `n = 8,000` to line 1. Predict both counts before you run it.
2. Change the growable array to grow by 1.5 times (`capacity + capacity / 2 + 1`). Count the copies for 50,000
   adds. Is it still O(1) amortised?
3. Write a method that removes duplicates from a `List<Integer>` with `list.contains` inside a loop, and count its
   steps. Then make it O(n).
4. The Practice room exercise for this lesson asks you to measure two versions of a method and explain the
   difference with counts and times.

Self-review: why can a single `add` to an `ArrayList` be O(n), while adding n elements is still O(n) in total?

## References

- [ArrayList (JDK 25 API): amortized constant time add; growth policy not specified](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/ArrayList.html)
- [ArrayList.java in JDK 25 (grow: preferred growth oldCapacity >> 1)](https://github.com/openjdk/jdk/blob/jdk-25-ga/src/java.base/share/classes/java/util/ArrayList.java)
- [HashSet (JDK 25 API): constant time basic operations, assuming a good hash function](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/HashSet.html)
- [Arrays.sort(int[]) (JDK 25 API): Dual-Pivot Quicksort, O(n log(n))](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/Arrays.html#sort(int%5B%5D))
- [System.nanoTime (JDK 25 API): only for elapsed time](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/lang/System.html#nanoTime())
- [JMH, the Java Microbenchmark Harness (OpenJDK Code Tools)](https://openjdk.org/projects/code-tools/jmh/)
- [JEP 230: Microbenchmark Suite (JDK 12)](https://openjdk.org/jeps/230)
- [JMH sample: dead-code elimination](https://github.com/openjdk/jmh/blob/master/jmh-samples/src/main/java/org/openjdk/jmh/samples/JMHSample_08_DeadCode.java)
- [System.currentTimeMillis (JDK 25 API): granularity depends on the operating system](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/lang/System.html#currentTimeMillis())
