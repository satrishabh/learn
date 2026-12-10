**Baseline:** Java 25; everything here also works on Java 21. **Prerequisites:** "Queues and deques: the largest
value in every window, a stack from a queue and a circular buffer" in this topic.

## What you will learn

- One binary search template, on a half-open range `[lo, hi)`, that finds the first position where a condition
  becomes true. Every problem below is that template with a different condition.
- Three problems, each with its brute force, the better solution and both costs:
  - the first and last position of a value in a sorted array with repeats
  - the smallest value in a rotated sorted array, and searching one
  - **searching the answer space:** the smallest daily study limit that finishes a course in a given number of days
- What `Arrays.binarySearch` does and does not promise, and the Java traps: the midpoint that overflows, `mid * mid`
  that overflows, and the loop that never ends.

**How the problems were chosen.** We checked the Tech Interview Handbook's practice plan, the NeetCode problem
list, GeeksforGeeks' binary search page and the USACO Guide's binary search module. The Tech Interview Handbook's
binary search page, InterviewBit, LeetCode Discuss and a Reddit search could not be read.

- The rotated sorted array, both its minimum and a search in it, appeared on three lists.
- Binary search on the answer appeared on three: NeetCode's eating speed, shipping capacity and array split problems,
  GeeksforGeeks' stall placement problem, and the USACO module, which teaches it as a technique of its own.
- The first and last position of a value and the integer square root appeared on two each.

The problems below are written for this site. The eating-speed shape is this lesson's practice exercise.

## One template: the first position where a condition becomes true

Binary search works whenever a yes-or-no question about a position is **monotonic**: false for a while, then true
from some point on, and never false again. Each step looks at the middle position and throws away the half that
cannot hold the first true.

```mermaid
flowchart LR
    accTitle: Binary search finds the first true in a monotonic condition
    accDescr: Positions lo to hi minus 1 hold a condition that is false, false, false, then true, true. The search keeps a half-open range. If the condition at mid is true, the first true is at mid or to its left, so hi becomes mid. If it is false, the first true is to the right, so lo becomes mid plus 1. When lo equals hi, lo is the first true, or hi if there is none.
    A["lo, hi = 0, n"] --> B{"lo < hi?"}
    B -->|no| R["answer = lo"]
    B -->|yes| C["mid = (lo + hi) >>> 1"]
    C --> D{"condition(mid)?"}
    D -->|true| E["hi = mid: first true is at mid or left"]
    D -->|false| F["lo = mid + 1: first true is right of mid"]
    E --> B
    F --> B
```

```java
int lo = 0, hi = n;                     // the answer is somewhere in [lo, hi]; hi = n means "none"
while (lo < hi) {
    int mid = (lo + hi) >>> 1;          // lo <= mid < hi, so the range always shrinks
    if (condition(mid)) hi = mid; else lo = mid + 1;
}
return lo;
```

Two properties make it safe. `mid` is always strictly less than `hi`, so `hi = mid` shrinks the range, and
`lo = mid + 1` shrinks it too, so the loop ends after about log₂ n steps. When it ends, `lo == hi`, and every
position left of `lo` is false and every position from `lo` on is true.

Interviewers care less about which template you use than about whether you can say what the range means and why the
loop ends. Pick one form and use it everywhere.

## Arrays.binarySearch: what it promises

The JDK's `Arrays.binarySearch(int[] a, int key)` returns the key's index if it is there, and otherwise
`-(insertion point) - 1`, where the insertion point is "the index of the first element greater than the key, or
a.length" if every element is smaller. The negative form keeps "found at 0" and "not found" apart. Its documentation
also says two things that matter in interviews:

- The array must be sorted. "If it is not sorted, the results are undefined."
- "If the array contains multiple elements with the specified value, there is no guarantee which one will be found."

So it cannot answer "where is the first 50?" Line 1 of the worked example shows it returning index 3, the last of
three 50s. `Collections.binarySearch` makes the same promises for a `List`. On a list without `RandomAccess`, such as
`LinkedList`, it does O(n) link traversals and O(log n) comparisons, according to its documentation.

## Problem 1: the first and last position of a value

**Problem.** `scores` is sorted and may repeat values. Return the first and last index of `x`, or `[-1, -1]` if it
is not there.

**Brute force:** one pass, remembering the first and the latest match. O(n) time, O(1) space.

**Two binary searches.** The template with the condition `a[mid] >= x` gives the **lower bound**: the first index
whose value is at least `x`. With `a[mid] > x` it gives the **upper bound**: the first index past every `x`.

- If the lower bound is `a.length`, or `a[lower] != x`, the value is not there.
- Otherwise the answer is `[lower, upper - 1]`.

Each search is O(log n), so the whole answer is O(log n) time and O(1) space. The lower bound is also the insertion
point: for 60 in `[35, 50, 50, 50, 72, 72, 90]` it is 4, and `Arrays.binarySearch` returns `-4 - 1 = -5`.

**Likely follow-up:** "How many times does `x` appear?" `upper - lower`, still O(log n).

## Problem 2: a rotated sorted array

**Problem.** An ascending array of distinct values was rotated: some prefix was moved to the end, as in
`[40, 55, 70, 85, 10, 20, 30]`. (a) Find the index of the smallest value. (b) Find the index of `x`, or -1.

**Brute force:** a linear scan for each. O(n) time, O(1) space.

**(a) The smallest value.** Compare the middle with the **last** element of the range. If `a[mid] > a[hi]`, a drop
lies between them, so the smallest value is to the right of `mid`: `lo = mid + 1`. Otherwise `mid` to `hi` is
ascending, so the smallest is at `mid` or to its left: `hi = mid`. This is the template with the condition
`a[mid] <= a[last]`, which is false on the high run and true on the low run.

Compare with the last element, not the first. An array that was not rotated at all, such as `[10, 20, 30]`, has
`a[mid] >= a[lo]` everywhere, so the first element cannot tell the two runs apart.

**(b) Searching it.** At any `mid`, at least one half is sorted. If `a[lo] <= a[mid]`, the left half is; check
whether `x` lies in its range, and search there or in the other half. Otherwise the right half is sorted; do the
same with it. O(log n) time, O(1) space for both parts.

**Distinct values matter.** With repeats, `a[lo] == a[mid] == a[hi]` gives no hint which half holds the drop, as in
`[1, 1, 1, 0, 1]` and `[1, 0, 1, 1, 1]`. The usual fix is to shrink the range by one, which makes the worst case
O(n). Say so if the interviewer asks about duplicates.

## Problem 3: searching the answer space

**Problem.** A course has lessons in a fixed order, `minutes[i]` long. A learner takes whole lessons, in order, and
sets a daily limit: a day's lessons must add up to at most the limit. What is the smallest limit that finishes the
course in at most `days` days?

There is no sorted array here. The trick is to binary search over the **answers**:

- `daysNeeded(limit)` fills each day greedily until the next lesson would go over the limit. A larger limit never
  needs more days, so "the limit fits in `days`" is false for small limits and true from some limit on. That is the
  monotonic condition the template needs.
- The answer is at least the longest lesson, because no limit below that fits it in a day. It is at most the total,
  because one day then holds everything. Those are the starting `lo` and `hi`.
- The template then finds the first limit that fits.

Line 3 of the worked example shows the boundary for `[30, 45, 20, 60, 25, 40, 35]` and 3 days: limits 90 to 94 need
4 days, and 95 needs 3 (30 + 45 + 20, then 60 + 25, then 40 + 35).

**Brute force:** try every limit from the longest lesson upwards. O(n·(S − max)) time, where S is the total. For
200,000 lessons of up to 50 minutes, S is over 5 million, so that is more than 10¹¹ steps.

**Better:** O(n log S) time: about 23 calls of the O(n) greedy check for S = 5,100,000, and O(1) extra space. Line 7
runs it on 200,000 lessons in well under a second.

Use `long` for `lo`, `hi` and the running total. A sum of `int` values can pass `Integer.MAX_VALUE` long before the
input looks large.

**The warm-up form: the integer square root.** "The largest `r` with `r * r <= x`" is the same idea, but it asks
for the **last** true. Then `lo = mid` is the natural move, and the midpoint must round up: `(lo + hi + 1) >>> 1`.
With `lo = 3`, `hi = 4` and a midpoint that rounds down, `mid` is 3, `lo = mid` changes nothing, and the loop never
ends.

**Likely follow-ups:** the same shape asks for the slowest eating or grading speed that finishes in h hours, the
smallest ship capacity for d days, or splitting an array into k parts with the smallest largest sum. Each one needs
a greedy check and a proof that the check is monotonic.

## Java traps

**The midpoint can overflow.** In 2006 Joshua Bloch wrote that `int mid = (low + high) / 2` in
`java.util.Arrays`' binary search, and in many other binary searches, fails once `low + high` passes
`Integer.MAX_VALUE`, which needs arrays of about a billion elements or more. In Java, an `int` addition that
overflows keeps the low-order bits, so the sum wraps to a negative number (JLS 15.18.2). Line 5 shows it:
`(2,000,000,000 + 2,100,000,000) / 2` is -97,483,648. Two fixes:

- `lo + (hi - lo) / 2`, which works whenever `lo <= hi`.
- `(lo + hi) >>> 1`. The unsigned shift treats the wrapped sum as an unsigned 32-bit number, which it is when both
  are non-negative. The JDK 25 source of `Arrays.binarySearch0` uses this one.

On the answer space the values, not the indexes, can be huge, so use `long` there.

**`mid * mid` can overflow too.** 46,341² is 2,147,488,281, just above `Integer.MAX_VALUE`, and as an `int` it wraps
to -2,147,479,015 (line 5). Make `mid` a `long`, or compare `mid <= x / mid` instead.

**`lo = mid` with a midpoint that rounds down** loops forever once `hi = lo + 1`. Round the midpoint up, or switch to
the "first true" form.

## Worked example

`BinarySearch.java` solves the three problems and the square root warm-up and shows the traps. It checks each
solution against a brute force (and `isqrt` against `Math.sqrt`) on 2,000 random cases, and runs the daily limit
search on 200,000 lessons.

```java
import java.util.Arrays;
import java.util.Random;

public class BinarySearch {
    // First index i with a[i] >= x (a.length if none). Half-open range [lo, hi).
    static int lowerBound(int[] a, int x) {
        int lo = 0, hi = a.length;
        while (lo < hi) {
            int mid = (lo + hi) >>> 1;
            if (a[mid] < x) lo = mid + 1; else hi = mid;
        }
        return lo;
    }

    // First index i with a[i] > x.
    static int upperBound(int[] a, int x) {
        int lo = 0, hi = a.length;
        while (lo < hi) {
            int mid = (lo + hi) >>> 1;
            if (a[mid] <= x) lo = mid + 1; else hi = mid;
        }
        return lo;
    }

    // Problem 1: first and last index of x, or [-1, -1].
    static int[] firstAndLast(int[] a, int x) {
        int first = lowerBound(a, x);
        if (first == a.length || a[first] != x) return new int[] {-1, -1};
        return new int[] {first, upperBound(a, x) - 1};
    }

    static int[] firstAndLastBrute(int[] a, int x) {
        int first = -1, last = -1;
        for (int i = 0; i < a.length; i++) if (a[i] == x) { if (first < 0) first = i; last = i; }
        return new int[] {first, last};
    }

    // Problem 2a: index of the smallest value in a rotated array of distinct values.
    static int rotationPoint(int[] a) {
        int lo = 0, hi = a.length - 1;
        while (lo < hi) {
            int mid = (lo + hi) >>> 1;
            if (a[mid] > a[hi]) lo = mid + 1;   // the drop is to the right of mid
            else hi = mid;                      // mid is in the low run; the minimum is at mid or left
        }
        return lo;
    }

    // Problem 2b: index of x in a rotated array of distinct values, or -1.
    static int searchRotated(int[] a, int x) {
        int lo = 0, hi = a.length - 1;
        while (lo <= hi) {
            int mid = (lo + hi) >>> 1;
            if (a[mid] == x) return mid;
            if (a[lo] <= a[mid]) {              // left half [lo, mid] is sorted
                if (a[lo] <= x && x < a[mid]) hi = mid - 1; else lo = mid + 1;
            } else {                            // right half [mid, hi] is sorted
                if (a[mid] < x && x <= a[hi]) lo = mid + 1; else hi = mid - 1;
            }
        }
        return -1;
    }

    static int indexOf(int[] a, int x) {
        for (int i = 0; i < a.length; i++) if (a[i] == x) return i;
        return -1;
    }

    // Problem 3: lessons in order, minutes[i] each, whole lessons per day. Smallest daily limit that fits in `days`.
    static int daysNeeded(int[] minutes, long limit) {
        int days = 1; long today = 0;
        for (int m : minutes) {
            if (today + m > limit) { days++; today = 0; }
            today += m;
        }
        return days;
    }

    static long smallestDailyLimit(int[] minutes, int days) {
        long lo = Arrays.stream(minutes).max().orElseThrow();   // a limit below this can never fit a lesson
        long hi = Arrays.stream(minutes).asLongStream().sum();  // one day for everything always fits
        while (lo < hi) {
            long mid = (lo + hi) >>> 1;
            if (daysNeeded(minutes, mid) <= days) hi = mid;     // fits: try smaller
            else lo = mid + 1;                                  // does not fit: need more
        }
        return lo;
    }

    static long smallestDailyLimitBrute(int[] minutes, int days) {
        long limit = Arrays.stream(minutes).max().orElseThrow();
        while (daysNeeded(minutes, limit) > days) limit++;
        return limit;
    }

    // Warm-up on the answer space: floor of the square root, with long to avoid mid * mid overflow.
    static int isqrt(int x) {
        long lo = 0, hi = x;
        while (lo < hi) {
            long mid = (lo + hi + 1) >>> 1;     // round up, because lo = mid below
            if (mid * mid <= x) lo = mid; else hi = mid - 1;
        }
        return (int) lo;
    }

    public static void main(String[] args) {
        int[] scores = {35, 50, 50, 50, 72, 72, 90};
        System.out.println("1 scores " + Arrays.toString(scores)
            + ": 50 at " + Arrays.toString(firstAndLast(scores, 50))
            + ", 72 at " + Arrays.toString(firstAndLast(scores, 72))
            + ", 60 at " + Arrays.toString(firstAndLast(scores, 60)));
        System.out.println("  lowerBound(60) = " + lowerBound(scores, 60)
            + ", Arrays.binarySearch(60) = " + Arrays.binarySearch(scores, 60)
            + ", Arrays.binarySearch(50) = " + Arrays.binarySearch(scores, 50));

        int[] rotated = {40, 55, 70, 85, 10, 20, 30};
        System.out.println("2 rotated " + Arrays.toString(rotated) + ": minimum at " + rotationPoint(rotated)
            + ", 20 at " + searchRotated(rotated, 20) + ", 55 at " + searchRotated(rotated, 55)
            + ", 60 at " + searchRotated(rotated, 60));

        int[] minutes = {30, 45, 20, 60, 25, 40, 35};
        System.out.println("3 lessons " + Arrays.toString(minutes) + " in 3 days: smallest daily limit "
            + smallestDailyLimit(minutes, 3));
        for (long limit = 90; limit <= 95; limit++) {
            System.out.print((limit == 90 ? "  limit -> days:" : "") + " " + limit + "->" + daysNeeded(minutes, limit));
        }
        System.out.println();
        System.out.println("4 isqrt: 0->" + isqrt(0) + ", 15->" + isqrt(15) + ", 16->" + isqrt(16)
            + ", 2147483647->" + isqrt(Integer.MAX_VALUE));

        int lo = 2_000_000_000, hi = 2_100_000_000;
        System.out.println("5 traps: (lo + hi) / 2 = " + (lo + hi) / 2 + ", (lo + hi) >>> 1 = " + ((lo + hi) >>> 1)
            + ", lo + (hi - lo) / 2 = " + (lo + (hi - lo) / 2));
        int m = 46_341;
        System.out.println("  int " + m + " * " + m + " = " + (m * m) + ", as long = " + ((long) m * m));

        Random random = new Random(6);
        boolean ok1 = true, ok2 = true, ok3 = true, ok4 = true;
        for (int t = 0; t < 2_000; t++) {
            int n = 1 + random.nextInt(30);
            int[] a = random.ints(n, 0, 20).sorted().toArray();
            int x = random.nextInt(22) - 1;
            ok1 &= Arrays.equals(firstAndLast(a, x), firstAndLastBrute(a, x));

            int[] distinct = random.ints(0, 1000).distinct().limit(n).sorted().toArray();
            int k = random.nextInt(n);
            int[] r = new int[n];
            for (int i = 0; i < n; i++) r[i] = distinct[(i + k) % n];
            int target = random.nextBoolean() ? r[random.nextInt(n)] : random.nextInt(1000);
            ok2 &= r[rotationPoint(r)] == distinct[0] && searchRotated(r, target) == indexOf(r, target);

            int[] mins = random.ints(n, 1, 60).toArray();
            int days = 1 + random.nextInt(n);
            ok3 &= smallestDailyLimit(mins, days) == smallestDailyLimitBrute(mins, days);

            int v = random.nextInt(Integer.MAX_VALUE);
            ok4 &= isqrt(v) == (int) Math.floor(Math.sqrt(v));
        }
        System.out.println("6 2,000 random cases each: first and last " + ok1 + ", rotated " + ok2
            + ", daily limit " + ok3 + ", isqrt against Math.sqrt " + ok4);

        int[] big = new int[200_000];
        for (int i = 0; i < big.length; i++) big[i] = 1 + i % 50;
        long start = System.nanoTime();
        long limit = smallestDailyLimit(big, 10);
        long ms = (System.nanoTime() - start) / 1_000_000;
        System.out.println("7 n = 200,000 lessons in 10 days: limit " + limit + ", days at limit "
            + daysNeeded(big, limit) + ", at limit - 1 " + daysNeeded(big, limit - 1) + ", under 1 s: " + (ms < 1_000));
    }
}
```

Output on JDK 25 (JDK 21 prints the same):

```text
1 scores [35, 50, 50, 50, 72, 72, 90]: 50 at [1, 3], 72 at [4, 5], 60 at [-1, -1]
  lowerBound(60) = 4, Arrays.binarySearch(60) = -5, Arrays.binarySearch(50) = 3
2 rotated [40, 55, 70, 85, 10, 20, 30]: minimum at 4, 20 at 5, 55 at 1, 60 at -1
3 lessons [30, 45, 20, 60, 25, 40, 35] in 3 days: smallest daily limit 95
  limit -> days: 90->4 91->4 92->4 93->4 94->4 95->3
4 isqrt: 0->0, 15->3, 16->4, 2147483647->46340
5 traps: (lo + hi) / 2 = -97483648, (lo + hi) >>> 1 = 2050000000, lo + (hi - lo) / 2 = 2050000000
  int 46341 * 46341 = -2147479015, as long = 2147488281
6 2,000 random cases each: first and last true, rotated true, daily limit true, isqrt against Math.sqrt true
7 n = 200,000 lessons in 10 days: limit 510000, days at limit 10, at limit - 1 11, under 1 s: true
```

What to notice:

- **Line 1:** the lower and upper bounds give both ends of each run of repeats. For 60, which is missing, the lower
  bound is 4, its insertion point, and `Arrays.binarySearch` encodes that as -5. For 50 it returned 3, the last of
  the three 50s; the documentation allows any of them.
- **Line 2:** the smallest value, 10, is at index 4, and the rotated search finds values on both sides of the drop.
- **Line 3:** the limits from 90 to 94 all need 4 days and 95 is the first that needs 3. That boundary is what the
  search finds without trying each limit.
- **Line 4:** the square root of `Integer.MAX_VALUE` is 46,340, found with a `long` midpoint and a midpoint that
  rounds up.
- **Line 5:** `(lo + hi) / 2` turns negative on large indexes, while `>>> 1` and `lo + (hi - lo) / 2` do not;
  46,341² wraps as an `int`.
- **Lines 6 and 7:** the solutions agree with the brute forces, and the answer space search handles a total of
  5,100,000 minutes: 10 days at the limit, 11 days one minute below it.

## Common mistakes

- Using `Arrays.binarySearch` to find the first or last copy of a repeated value, or calling it on unsorted data.
- Mixing range conventions: `while (lo <= hi)` with `hi = mid`, which can loop forever, or `hi = a.length - 1` with
  a "not found" answer of `a.length`.
- `(lo + hi) / 2` on `int` values that can be large, and `mid * mid` in `int`.
- `lo = mid` with a midpoint that rounds down.
- In the rotated array, comparing with the first element instead of the last, or assuming distinct values when the
  input can repeat.
- On the answer space, starting `lo` below the largest single item, so the greedy check is asked an impossible limit,
  or never stating why the check is monotonic.

## Complexity summary

| Problem | Brute force | Better | Extra space |
|---|---|---|---|
| First and last position | O(n) | O(log n) with a lower and an upper bound | O(1) |
| Rotated array: minimum and search | O(n) | O(log n) for distinct values; O(n) worst case with repeats | O(1) |
| Smallest daily limit | O(n·(S − max)) | O(n log S), S = the total | O(1) |
| Integer square root of x | O(√x) | O(log x) | O(1) |

## Practice and self-review

1. Write `lastTrue` for a condition that is true and then false, and use it for the largest index with
   `a[i] <= x`. Which way must the midpoint round?
2. Change problem 2(a) to return the rotation count `k` (how many elements were moved to the end). How does it relate
   to the index of the smallest value?
3. In problem 3, return the day plan (which lessons fall on which day) for the limit you found.
4. The Practice room exercise for this lesson asks for the slowest grading speed that finishes every pile of papers
   within a number of hours.

Self-review: for problem 3, explain in two sentences why a larger daily limit can never need more days. Without
that, binary search on the answer is not justified.

## References

- [Arrays.binarySearch(int[], int) (JDK 25 API): the return value, the insertion point, unsorted input and duplicates](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/Arrays.html#binarySearch(int%5B%5D,int))
- [Collections.binarySearch (JDK 25 API): log n for RandomAccess lists, O(n) link traversals otherwise](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/Collections.html#binarySearch(java.util.List,T))
- [Arrays.java in JDK 25 (binarySearch0 and its >>> 1 midpoint)](https://github.com/openjdk/jdk/blob/jdk-25-ga/src/java.base/share/classes/java/util/Arrays.java)
- [Joshua Bloch, "Extra, Extra - Read All About It: Nearly All Binary Searches and Mergesorts are Broken", Google Research blog, June 2, 2006](https://research.google/blog/extra-extra-read-all-about-it-nearly-all-binary-searches-and-mergesorts-are-broken/)
- [JLS 25, 15.18.2: integer addition overflow keeps the low-order bits](https://docs.oracle.com/javase/specs/jls/se25/html/jls-15.html#jls-15.18.2)
- [JLS 25, 15.17.1: integer multiplication overflow](https://docs.oracle.com/javase/specs/jls/se25/html/jls-15.html#jls-15.17.1)
- [JLS 25, 15.19: >>> shifts in zeros](https://docs.oracle.com/javase/specs/jls/se25/html/jls-15.html#jls-15.19)
- Lists used only to choose and rank the problems: [Tech Interview Handbook: practice plan](https://www.techinterviewhandbook.org/best-practice-questions/);
  [NeetCode problem list](https://github.com/neetcode-gh/leetcode);
  [GeeksforGeeks: binary search](https://www.geeksforgeeks.org/dsa/binary-search/);
  [USACO Guide: binary search](https://usaco.guide/silver/binary-search)
