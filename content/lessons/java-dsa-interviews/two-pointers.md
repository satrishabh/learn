**Baseline:** Java 25; everything here also works on Java 21. **Prerequisites:** "Arrays and hashing: the two-sum
family and frequency maps" in this topic.

## What you will learn

- The two shapes of the two-pointer pattern: pointers that start at both ends and move inwards, and a read pointer
  with a slower write pointer.
- Why moving one pointer at a time is safe: each move rules out answers that cannot be better.
- Five problems, each with its brute force, the improvement and both costs: a pair with a target sum in a sorted
  array, distinct triples with a target sum, a palindrome check, in-place de-duplication, and the widest container.
- The Java traps: `int` overflow in sums, `char` handling, and skipping duplicates correctly.

How the problems were chosen: across the public lists we checked (the Tech Interview Handbook's array, string and
practice-plan pages, GeeksforGeeks' two-pointer list, the NeetCode problem list and the USACO Guide's two-pointer
module), triples with a target sum and the sorted pair sum appeared in three each. The palindrome check, in-place
de-duplication, the widest container, merging sorted arrays and trapping rain water appeared in two each. The
problems below are written for this site. Sliding windows, where both pointers move the same way, are the next
lesson.

## The idea: rule out many answers per step

A brute force over pairs checks O(n²) combinations. Two pointers check O(n), because each step proves that a whole
group of pairs cannot be the answer, and discards it by moving one pointer.

Take a sorted array and a target. With `left` at the smallest value and `right` at the largest:

- If `a[left] + a[right]` is too small, then `a[left]` paired with anything at or before `right` is also too small,
  because those values are no bigger than `a[right]`. So `left` can never be part of the answer: move it right.
- If the sum is too big, the same argument removes `right`: move it left.

```mermaid
flowchart TD
    accTitle: The pair-sum loop on a sorted array
    accDescr: While left is less than right, compare the sum of the two values with the target. If it is equal, return the pair. If it is smaller, move left one step right, since left cannot pair with anything. If it is larger, move right one step left. When the pointers meet, there is no pair.
    S["left = 0, right = n - 1"] --> C{"left < right?"}
    C -->|no| N["no pair"]
    C -->|yes| T{"a[left] + a[right] vs target"}
    T -->|equal| F["found: (left, right)"]
    T -->|smaller| L["left++"] --> C
    T -->|larger| R["right--"] --> C
```

Each step moves one pointer, and the pointers meet after at most n - 1 steps: O(n) time and O(1) space. Compare that
with the hash-map version from the previous lessons: O(n) expected time but O(n) space, and no need for sorted input.
If the input is not sorted, sorting first costs O(n log n). Say which you would pick and why.

## Problem 1: a pair with a target sum in a sorted array

**Problem.** Lesson lengths in minutes are sorted. Find two lessons that together fill a study slot of exactly
`target` minutes.

**Brute force:** every pair, O(n²). **Two pointers:** the loop above, O(n) time and O(1) space.

**Java trap.** `a[left] + a[right]` is computed in `int` and can overflow silently. With values near two billion, the
overflowed sum can even equal the target and report a pair that does not exist. Add in `long`.

## Problem 2: distinct triples with a target sum

**Problem.** Given daily point changes, list every distinct triple of values that sums to `target`, each triple
once.

**Brute force:** three nested loops plus a set to remove repeats, O(n³).

**Improvement.** Sort. For each index `i`, run the pair-sum loop on the part after `i` with target
`target - a[i]`. That is n pair searches of O(n) each: O(n²) time. Extra space is O(1) besides the output and
whatever the sort uses.

The hard part in interviews is **duplicates**. Because the array is sorted, equal values sit next to each other:

- Skip an `i` whose value equals the previous `i`'s value: it would find the same triples again.
- After recording a triple, move both pointers, then skip any `left` value equal to the one just used.

## Problem 3: palindrome check, ignoring punctuation and case

**Problem.** Decide whether a lesson title reads the same backwards, counting only letters and digits and ignoring
case.

**Brute force:** build a cleaned, lower-cased copy and compare it with its reverse: O(n) time but O(n) extra space.
**Two pointers:** walk inwards from both ends, skipping characters that are not letters or digits and comparing
the rest with `Character.toLowerCase`: O(n) time and O(1) space.

**Java note.** `Character.isLetterOrDigit(char)` works on one UTF-16 code unit. Its documentation says it cannot
handle supplementary characters (such as many emoji), and points to the `int` code-point version for full Unicode.
Ask whether the input is ASCII. For most interview answers, saying that you know about the limitation is enough.

## Problem 4: remove repeats in place

**Problem.** A sorted array of learner ids has repeats. Keep one copy of each, in order, at the front of the same
array, and return how many there are.

**Brute force:** copy the distinct values into a new list: O(n) time and O(n) extra space. **Two pointers, same
direction:** `read` visits every element; `write` marks where the next distinct value goes. Copy `a[read]` to
`a[write]` only when it differs from the last value written. O(n) time and O(1) space. The same read and write shape
moves zeros to the end, removes a given value, or partitions an array.

## Problem 5: the widest container

**Problem.** Bars of given heights stand at positions 0 to n - 1. Pick two bars that, with the floor between them,
hold the most water: the area is the shorter bar's height times the distance.

**Brute force:** every pair, O(n²).

**Improvement.** Start with the widest pair. Then move the **shorter** bar inwards. Any container that keeps the
shorter bar and a closer partner is narrower, and its height cannot pass the shorter bar, so none of them can beat
the one just measured. One pass: O(n) time and O(1) space.

## Worked example

`TwoPointers.java` solves the five problems. It also checks the triples and the container against their brute forces
on 500 random inputs each.

```java
import java.util.*;

public class TwoPointers {
    // 1. Pair with a target sum in a SORTED array: one pointer at each end. O(n) time, O(1) space.
    static int[] pairSum(int[] sorted, int target) {
        int left = 0, right = sorted.length - 1;
        while (left < right) {
            long sum = (long) sorted[left] + sorted[right];      // long: two large ints can overflow
            if (sum == target) return new int[] {left, right};
            if (sum < target) left++;                            // need a bigger sum
            else right--;                                        // need a smaller sum
        }
        return new int[0];
    }

    // 2. All distinct triples that sum to target: sort, fix one value, pair-sum the rest. O(n^2) time,
    //    O(1) extra space besides the output (and the sort's own needs). Skipping equal neighbours avoids repeats.
    static List<List<Integer>> triples(int[] values, int target) {
        int[] a = values.clone();
        Arrays.sort(a);
        List<List<Integer>> out = new ArrayList<>();
        for (int i = 0; i < a.length - 2; i++) {
            if (i > 0 && a[i] == a[i - 1]) continue;             // same first value as before
            int left = i + 1, right = a.length - 1;
            while (left < right) {
                long sum = (long) a[i] + a[left] + a[right];
                if (sum < target) left++;
                else if (sum > target) right--;
                else {
                    out.add(List.of(a[i], a[left], a[right]));
                    left++;
                    right--;
                    while (left < right && a[left] == a[left - 1]) left++;   // skip repeated second values
                }
            }
        }
        return out;
    }

    // 2b. Brute force for checking: every triple, deduplicated through a set. O(n^3) time.
    static Set<List<Integer>> triplesBrute(int[] values, int target) {
        int[] a = values.clone();
        Arrays.sort(a);
        Set<List<Integer>> out = new LinkedHashSet<>();
        for (int i = 0; i < a.length; i++)
            for (int j = i + 1; j < a.length; j++)
                for (int k = j + 1; k < a.length; k++)
                    if ((long) a[i] + a[j] + a[k] == target) out.add(List.of(a[i], a[j], a[k]));
        return out;
    }

    // 3. Palindrome, ignoring case and anything that is not a letter or digit. O(n) time, O(1) space.
    static boolean palindrome(String s) {
        int left = 0, right = s.length() - 1;
        while (left < right) {
            char a = s.charAt(left), b = s.charAt(right);
            if (!Character.isLetterOrDigit(a)) left++;
            else if (!Character.isLetterOrDigit(b)) right--;
            else if (Character.toLowerCase(a) != Character.toLowerCase(b)) return false;
            else { left++; right--; }
        }
        return true;
    }

    // 4. Remove repeats from a sorted array in place: a write pointer trails a read pointer.
    //    Returns the new length; O(n) time, O(1) space.
    static int compact(int[] sorted) {
        int write = 0;
        for (int read = 0; read < sorted.length; read++)
            if (write == 0 || sorted[read] != sorted[write - 1]) sorted[write++] = sorted[read];
        return write;
    }

    // 5. Two walls that hold the most water: start wide, always move the shorter wall inwards.
    //    O(n) time, O(1) space.
    static long mostWater(int[] heights) {
        int left = 0, right = heights.length - 1;
        long best = 0;
        while (left < right) {
            long area = (long) Math.min(heights[left], heights[right]) * (right - left);
            best = Math.max(best, area);
            if (heights[left] < heights[right]) left++;
            else right--;
        }
        return best;
    }

    static long mostWaterBrute(int[] h) {
        long best = 0;
        for (int i = 0; i < h.length; i++)
            for (int j = i + 1; j < h.length; j++) best = Math.max(best, (long) Math.min(h[i], h[j]) * (j - i));
        return best;
    }

    public static void main(String[] args) {
        int[] minutes = {10, 15, 20, 25, 35, 50};
        System.out.println("1 pair to 45 in " + Arrays.toString(minutes) + ": " + Arrays.toString(pairSum(minutes, 45))
                + ", to 100: " + Arrays.toString(pairSum(minutes, 100))
                + ", big values: " + Arrays.toString(pairSum(new int[] {2_000_000_000, 2_100_000_000}, -194_967_296)));
        int[] changes = {-4, -1, -1, 0, 1, 2, -1};
        System.out.println("2 triples to 0 in " + Arrays.toString(changes) + ": " + triples(changes, 0));
        System.out.println("  all zeros: " + triples(new int[] {0, 0, 0, 0}, 0) + ", none: " + triples(new int[] {1, 2, 3}, 0));
        Random random = new Random(3);
        boolean agree = true;
        for (int t = 0; t < 500; t++) {
            int[] a = random.ints(random.nextInt(12), -5, 6).toArray();
            agree &= new LinkedHashSet<>(triples(a, 0)).equals(triplesBrute(a, 0)) && triples(a, 0).size() == triplesBrute(a, 0).size();
        }
        System.out.println("  500 random arrays: matches brute force: " + agree);
        System.out.println("3 palindrome \"Was it a car or a cat I saw?\": " + palindrome("Was it a car or a cat I saw?")
                + ", \"Lesson 1, nossel\": " + palindrome("Lesson 1, nossel") + ", \"\": " + palindrome("") + ", \"ab\": " + palindrome("ab"));
        int[] ids = {3, 3, 5, 8, 8, 8, 13};
        int n = compact(ids);
        System.out.println("4 compact: length " + n + ", " + Arrays.toString(Arrays.copyOf(ids, n)));
        int[] walls = {2, 8, 6, 3, 5, 4, 9, 3};
        System.out.println("5 most water in " + Arrays.toString(walls) + ": " + mostWater(walls) + " (brute force " + mostWaterBrute(walls) + ")");
        boolean waterAgree = true;
        for (int t = 0; t < 500; t++) {
            int[] h = random.ints(2 + random.nextInt(15), 0, 20).toArray();
            waterAgree &= mostWater(h) == mostWaterBrute(h);
        }
        System.out.println("  500 random walls: matches brute force: " + waterAgree);
    }
}
```

Output on JDK 25 (the same on JDK 21):

```text
1 pair to 45 in [10, 15, 20, 25, 35, 50]: [0, 4], to 100: [], big values: []
2 triples to 0 in [-4, -1, -1, 0, 1, 2, -1]: [[-1, -1, 2], [-1, 0, 1]]
  all zeros: [[0, 0, 0]], none: []
  500 random arrays: matches brute force: true
3 palindrome "Was it a car or a cat I saw?": true, "Lesson 1, nossel": true, "": true, "ab": false
4 compact: length 4, [3, 5, 8, 13]
5 most water in [2, 8, 6, 3, 5, 4, 9, 3]: 40 (brute force 40)
  500 random walls: matches brute force: true
```

What to notice:

- Line 1: the pair loop finds 10 + 35 first; it returns one valid pair, not all of them. The big-values case returns
  nothing because the sum is a `long`. In `int`, 2,000,000,000 + 2,100,000,000 wraps to exactly -194,967,296.
- Line 2: three `-1` values produce `[-1, -1, 2]` once, and `[0, 0, 0, 0]` gives one triple, not four.
- Line 3: the comma and the spaces are skipped, so `"Lesson 1, nossel"` counts as a palindrome.
- Line 5: the widest pair is not the answer. 8 and 9, five positions apart, hold 40.

## Common mistakes

- Using the pair loop on unsorted input. Sort first, or use a hash map.
- `while (left <= right)` in pair problems, which pairs an element with itself.
- Skipping duplicates before recording the first triple, or only on one side, which drops or repeats answers.
- Moving the taller bar in the container problem. That can only make the area smaller.
- Summing `int` values that can be large without widening to `long`.
- Returning a new array when the question says "in place". Ask what the caller expects.

## Complexity summary

| Problem | Brute force | Two pointers | Extra space |
|---|---|---|---|
| Pair with target, sorted input | O(n²) | O(n) | O(1) |
| Distinct triples with target | O(n³) | O(n²) after an O(n log n) sort | O(1) besides output |
| Palindrome ignoring punctuation | O(n) with a copy | O(n) | O(1) |
| Remove repeats from sorted array | O(n) with a copy | O(n) | O(1) |
| Widest container | O(n²) | O(n) | O(1) |

## Practice and self-review

1. Change `pairSum` to return every pair, not just the first. What must happen to both pointers after a match?
2. Extend `triples` to four values. What is the cost now?
3. Why is it safe to move the shorter bar, but not the taller one? Explain without code.
4. The Practice room exercise for this lesson asks you to merge two sorted arrays of timestamps in place.

Self-review: for each problem, can you state which answers one pointer move rules out?

## References

- [Arrays (JDK 25 API): sort, copyOf](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/Arrays.html)
- [Character (JDK 25 API): isLetterOrDigit, toLowerCase](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/lang/Character.html)
- [List (JDK 25 API): List.of](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/List.html)
- [JLS 25, 4.2.2: Integer Operations (no overflow indication)](https://docs.oracle.com/javase/specs/jls/se25/html/jls-4.html#jls-4.2.2)
- Lists used only to choose and rank the problems: [Tech Interview Handbook: arrays](https://www.techinterviewhandbook.org/algorithms/array/),
  [strings](https://www.techinterviewhandbook.org/algorithms/string/) and
  [practice plan](https://www.techinterviewhandbook.org/best-practice-questions/);
  [GeeksforGeeks: two-pointer problems](https://www.geeksforgeeks.org/dsa/top-problems-on-two-pointers-technique-for-interviews/);
  [NeetCode problem list](https://github.com/neetcode-gh/leetcode);
  [USACO Guide: two pointers](https://usaco.guide/silver/two-pointers)
