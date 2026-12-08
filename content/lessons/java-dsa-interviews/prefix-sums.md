**Baseline:** Java 25; everything here also works on Java 21. **Prerequisites:** "Arrays and hashing: the two-sum
family and frequency maps" in this topic.

## What you will learn

- How a prefix array answers "what is the total from day l to day r?" in constant time.
- The balance-point problem, solved with one running total.
- How prefix sums plus a hash map count (or find the longest) subarrays with a given total, including negative
  values, where a sliding window fails.
- The divisibility variant, and why Java's `%` needs `Math.floorMod` there.
- Products of all the other elements without division, from prefix and suffix products.

How the problems were chosen: across the public lists we checked (GeeksforGeeks' prefix-sum, array and hashing
problem lists, the Tech Interview Handbook's array page, the NeetCode problem list and the USACO Guide's prefix-sum
module), the product of all other elements appeared in four, counting or finding subarrays with a given total in
three, and the
balance point and range totals in two each. The problems below are written for this site.

## The idea: store running totals once

A learner's study minutes per day are `{30, 0, 45, 20, 15, 60, 10}`. Write down the running total before each
day: `prefix[i]` is the sum of the first `i` days. The array has one more entry than there are days, and
`prefix[0] = 0`. Then the total for days `l` to `r` is the running total after day `r`, minus the running total
before day `l`:

```text
minutes:   30   0  45  20  15  60  10
prefix:  0  30  30  75  95 110 170 180
days 2..4 = prefix[5] - prefix[2] = 110 - 30 = 80
```

Building the array is O(n). Each query is then O(1), against O(r - l) for adding up the range every time. That
matters when the same array gets many queries, the usual follow-up.

Two details make this correct in Java:

- **Length n + 1 with a leading 0.** Without it, a range that starts at day 0 needs a special case.
- **`long` totals.** Sums of many `int` values can overflow `int` without any error. Ask about the value range, and
  default to `long`.

```mermaid
flowchart TD
    accTitle: Which prefix-sum tool fits the question
    accDescr: Many range totals on a fixed array use a prefix array with O(1) queries. Counting subarrays with a given total uses prefix sums and a map of how often each prefix occurred. The longest subarray with a given total uses a map from each prefix to its first index. Subarrays whose total is divisible by k use a count per remainder computed with Math.floorMod. The product of all other elements uses prefix and suffix products without division.
    Q{"What is asked?"}
    Q -->|"Many range totals"| A["Prefix array: P[r+1] - P[l]"]
    Q -->|"How many subarrays total k?"| B["Prefix + map: count of each prefix"]
    Q -->|"Longest subarray totalling k?"| C["Prefix + map: first index of each prefix"]
    Q -->|"Totals divisible by k?"| D["Count per remainder, Math.floorMod"]
    Q -->|"Product of all the others?"| E["Prefix and suffix products, no division"]
```

## The balance point

**Problem.** Points earned per lesson form an array. Find the first lesson where the points before it equal the
points after it, or -1 if there is none.

**Brute force.** For each index, add up both sides: O(n²).

**Improvement.** Compute the total once. Walking left to right with a running `left` total, the right side is
`total - left - points[i]`. One pass, O(n) time and O(1) space. For `[2, 7, 3, 4, 5]` the answer is index 2 (2 + 7
on the left, 4 + 5 on the right). A single element is its own balance point, because both sides are empty.

## Counting subarrays with a given total

**Problem.** Daily point changes can be negative (a learner loses points for a failed retry). Count the stretches of
consecutive days whose changes add up to exactly `k`.

**Brute force.** For each start, extend the end while keeping a running sum: O(n²) time, O(1) space.

**Why a sliding window fails.** A window grows while the sum is too small and shrinks when it is too large. That
works only when every value is positive, so adding always increases the sum. With negatives or zeros it misses
answers.

**Improvement.** A stretch from just after position `i` to position `j` totals `prefix[j] - prefix[i]`. So at each
position, with running total `sum`, the number of stretches ending here that total `k` is the number of earlier
prefixes equal to `sum - k`. Keep a `HashMap` from prefix value to how often it has occurred. It is the two-sum idea
again, applied to prefixes.

- **Seed the map with `{0: 1}`.** That is the empty prefix before the first day, and it counts stretches that start
  at day 0. Forgetting it is the most common bug.
- **Look up before you insert,** as in two-sum, so a stretch of length zero is never counted.
- Cost: O(n) expected time and O(n) space.

Variants:

- **Longest stretch totalling k:** store the *first* index of each prefix (`putIfAbsent`), with 0 mapped to -1.
  The longest stretch ending at `i` starts right after the earliest matching prefix.
- **Totals divisible by k:** two prefixes with the same remainder bound a stretch whose total is divisible by `k`.
  Count prefixes per remainder. In Java, `-1 % 5` is `-1`: the remainder operator keeps the sign of the dividend
  (JLS 15.17.3). So with negative values, `-1` and `4` land in different buckets although they are the same
  remainder. `Math.floorMod(-1, 5)` is `4`: its result has the sign of the divisor.
- **Equal numbers of two kinds** (right and wrong answers, say): count one kind as +1 and the other as -1, and look
  for the longest stretch with total 0. The practice exercise uses this.

## Products of all the other elements

**Problem.** For each element, return the product of all the others, without using division.

**Why no division?** Dividing the total product by each element fails as soon as an element is 0, and interviewers
forbid it to see the prefix idea.

**Improvement.** The product of the others is (the product of everything to the left) × (the product of everything
to the right). One pass left to right writes the left products into the output; a second pass right to left
multiplies in a running right product. O(n) time and O(1) extra space besides the output. Zeros need no special
case: one zero leaves a single non-zero result, at the zero's position, and two zeros make every result 0.

## Worked example

`PrefixSums.java` solves each problem above, checks the counting solution against the brute force, and shows the
`%` trap.

```java
import java.util.*;

public class PrefixSums {
    // 1. Range totals. prefix[i] is the sum of the first i values, so prefix has n + 1 entries and prefix[0] = 0.
    //    Build O(n); each query O(1): the sum of minutes[l..r] is prefix[r + 1] - prefix[l].
    static long[] prefix(int[] minutes) {
        long[] p = new long[minutes.length + 1];          // long: a sum of many ints can overflow int
        for (int i = 0; i < minutes.length; i++) p[i + 1] = p[i] + minutes[i];
        return p;
    }
    static long rangeSum(long[] p, int l, int r) { return p[r + 1] - p[l]; }

    // 2. Balance day: the first index whose left total equals its right total. O(n) time, O(1) space.
    static int balanceIndex(int[] points) {
        long total = 0, left = 0;
        for (int x : points) total += x;
        for (int i = 0; i < points.length; i++) {
            if (left == total - left - points[i]) return i;
            left += points[i];
        }
        return -1;
    }

    // 3a. Brute force: every start, running sum to every end. O(n^2) time, O(1) space.
    static long countSumKBrute(int[] a, int k) {
        long count = 0;
        for (int i = 0; i < a.length; i++) {
            long sum = 0;
            for (int j = i; j < a.length; j++) if ((sum += a[j]) == k) count++;
        }
        return count;
    }

    // 3b. Count subarrays with sum k: a subarray (i..j] sums to k when prefix[j] - prefix[i] == k, so at each
    //     prefix, add how many earlier prefixes equal prefix - k. Seed {0: 1} for subarrays that start at index 0.
    //     O(n) expected time, O(n) space, and negative values are fine.
    static long countSumK(int[] a, int k) {
        Map<Long, Integer> seen = new HashMap<>();
        seen.put(0L, 1);
        long sum = 0, count = 0;
        for (int x : a) {
            sum += x;
            count += seen.getOrDefault(sum - k, 0);
            seen.merge(sum, 1, Integer::sum);
        }
        return count;
    }

    // 3c. Longest subarray with sum k: keep the FIRST index of each prefix value. O(n) expected time, O(n) space.
    static int longestSumK(int[] a, int k) {
        Map<Long, Integer> first = new HashMap<>();
        first.put(0L, -1);
        long sum = 0;
        int best = 0;
        for (int i = 0; i < a.length; i++) {
            sum += a[i];
            Integer start = first.get(sum - k);
            if (start != null) best = Math.max(best, i - start);
            first.putIfAbsent(sum, i);
        }
        return best;
    }

    // 3d. Count subarrays whose sum is divisible by k: equal remainders of two prefixes. Use Math.floorMod,
    //     because % keeps the sign of a negative dividend (-1 % 5 == -1, but floorMod(-1, 5) == 4).
    static long countDivisible(int[] a, int k) {
        long[] byRemainder = new long[k];
        byRemainder[0] = 1;
        long sum = 0, count = 0;
        for (int x : a) {
            sum += x;
            int r = (int) Math.floorMod(sum, (long) k);
            count += byRemainder[r]++;
        }
        return count;
    }

    // 4. Product of all the other values, without division: left products times right products.
    //    O(n) time; O(1) extra space besides the output array.
    static long[] productOfOthers(int[] a) {
        long[] out = new long[a.length];
        long left = 1;
        for (int i = 0; i < a.length; i++) { out[i] = left; left *= a[i]; }
        long right = 1;
        for (int i = a.length - 1; i >= 0; i--) { out[i] *= right; right *= a[i]; }
        return out;
    }

    public static void main(String[] args) {
        int[] minutes = {30, 0, 45, 20, 15, 60, 10};
        long[] p = prefix(minutes);
        System.out.println("1 prefix " + Arrays.toString(p));
        System.out.println("  days 2..4: " + rangeSum(p, 2, 4) + ", days 0..6: " + rangeSum(p, 0, 6) + ", day 5 alone: " + rangeSum(p, 5, 5));
        System.out.println("2 balance index of [2, 7, 3, 4, 5]: " + balanceIndex(new int[] {2, 7, 3, 4, 5})
                + ", of [1, 2, 3]: " + balanceIndex(new int[] {1, 2, 3}) + ", of [5]: " + balanceIndex(new int[] {5}));
        int[][] tests = { {1, 2, 3, -2, 2}, {3, 4, 7, 2, -3, 1, 4, 2}, {0, 0, 0}, {} };
        int[] ks = {3, 7, 0, 5};
        for (int t = 0; t < tests.length; t++)
            System.out.println("3 sum " + ks[t] + " in " + Arrays.toString(tests[t]) + ": count " + countSumK(tests[t], ks[t])
                    + " (brute force " + countSumKBrute(tests[t], ks[t]) + "), longest " + longestSumK(tests[t], ks[t]));
        System.out.println("  % versus floorMod: -1 % 5 = " + (-1 % 5) + ", floorMod(-1, 5) = " + Math.floorMod(-1, 5));
        System.out.println("  divisible by 5 in [4, 5, 0, -2, -3, 1]: " + countDivisible(new int[] {4, 5, 0, -2, -3, 1}, 5));
        System.out.println("4 product of others [2, 3, 4, 5]: " + Arrays.toString(productOfOthers(new int[] {2, 3, 4, 5}))
                + ", [3, 0, 4]: " + Arrays.toString(productOfOthers(new int[] {3, 0, 4}))
                + ", [0, 2, 0]: " + Arrays.toString(productOfOthers(new int[] {0, 2, 0})));
    }
}
```

Output on JDK 25 (the same on JDK 21):

```text
1 prefix [0, 30, 30, 75, 95, 110, 170, 180]
  days 2..4: 80, days 0..6: 180, day 5 alone: 60
2 balance index of [2, 7, 3, 4, 5]: 2, of [1, 2, 3]: -1, of [5]: 0
3 sum 3 in [1, 2, 3, -2, 2]: count 4 (brute force 4), longest 3
3 sum 7 in [3, 4, 7, 2, -3, 1, 4, 2]: count 4 (brute force 4), longest 4
3 sum 0 in [0, 0, 0]: count 6 (brute force 6), longest 3
3 sum 5 in []: count 0 (brute force 0), longest 0
  % versus floorMod: -1 % 5 = -1, floorMod(-1, 5) = 4
  divisible by 5 in [4, 5, 0, -2, -3, 1]: 7
4 product of others [2, 3, 4, 5]: [60, 40, 30, 24], [3, 0, 4]: [0, 12, 0], [0, 2, 0]: [0, 0, 0]
```

What to notice:

- Day 5 alone is `prefix[6] - prefix[5] = 60`: single-day queries need no special case.
- `[0, 0, 0]` with total 0 has 6 stretches: three of length one, two of length two and one of length three. Only
  the `{0: 1}` seed and counting (not just a set) get this right.
- In `[3, 4, 7, 2, -3, 1, 4, 2]` the negative value means a sliding window is not safe; the map method agrees
  with the brute force.
- `-1 % 5` prints `-1`. `countDivisible` uses `floorMod`, so negative prefixes find their bucket.
- `[0, 2, 0]` gives all zeros, and `[3, 0, 4]` gives 12 only where the zero is.

## Common mistakes

- Forgetting the `{0: 1}` seed, or the `0 → -1` seed for the longest variant, so stretches that start at the first
  element are missed.
- Inserting the current prefix before looking up `sum - k`. With `k = 0` that counts every empty stretch.
- `int` prefix sums that overflow. Use `long`, and say why.
- Using `%` with negative numbers to pick an array bucket: a negative index throws
  `ArrayIndexOutOfBoundsException`, and a map gives two keys for one remainder.
- Reaching for a sliding window when values can be negative.
- Off-by-one ranges: decide whether `r` is inclusive, and write `prefix[r + 1] - prefix[l]` to match.

## Complexity summary

| Problem | Brute force | With prefix sums | Extra space |
|---|---|---|---|
| q range totals | O(n · q) | O(n + q) | O(n) |
| Balance point | O(n²) | O(n) | O(1) |
| Count stretches totalling k | O(n²) | O(n) expected | O(n) |
| Longest stretch totalling k | O(n²) | O(n) expected | O(n) |
| Stretches divisible by k | O(n²) | O(n + k) | O(k) |
| Product of the others | O(n²) | O(n) | O(1) besides the output |

## Practice and self-review

1. Extend `prefix` to a 2-D grid: what is the total of a rectangle in terms of four prefix values?
2. Why does `countDivisible` use an array of size `k`, where `countSumK` needs a map?
3. Return the start and end of the longest stretch totalling `k`, not just its length.
4. The Practice room exercise for this lesson asks for the longest run of quiz answers with as many right answers as
   wrong ones.

Self-review: can you explain, without code, why the map stores counts for "how many" and first indexes for
"longest"?

## References

- [Math (JDK 25 API): floorMod](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/lang/Math.html#floorMod(long,long))
- [JLS 25, 15.17.3: Remainder Operator %](https://docs.oracle.com/javase/specs/jls/se25/html/jls-15.html#jls-15.17.3)
- [Map (JDK 25 API): merge, getOrDefault, putIfAbsent](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/Map.html)
- [HashMap (JDK 25 API)](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/HashMap.html)
- [Arrays (JDK 25 API): toString, fill](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/Arrays.html)
- Lists used only to choose and rank the problems: [GeeksforGeeks: top prefix-sum problems](https://www.geeksforgeeks.org/dsa/top-problems-on-prefix-sum-technique-for-interviews/),
  [Tech Interview Handbook: arrays](https://www.techinterviewhandbook.org/algorithms/array/),
  [NeetCode problem list](https://github.com/neetcode-gh/leetcode),
  [USACO Guide: prefix sums](https://usaco.guide/silver/prefix-sums),
  [GeeksforGeeks: top array problems](https://www.geeksforgeeks.org/top-50-array-coding-problems-for-interviews/),
  [GeeksforGeeks: hashing problems](https://www.geeksforgeeks.org/top-50-problems-on-hash-data-structure-asked-in-sde-interviews/)
