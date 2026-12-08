**Baseline:** Java 25; everything here also works on Java 21. **Prerequisites:** "Two pointers: pairs, triples,
palindromes and in-place arrays" in this topic.

## What you will learn

- The two kinds of sliding window. A **fixed window** keeps a set length. A **variable window** grows on the right
  and shrinks on the left.
- The rule that makes a variable window correct: once a window breaks the condition, every longer window that
  starts at the same place also breaks it.
- Five problems, each with its brute force, the improvement and both costs:
  - the best total over k days in a row
  - the longest stretch with no repeated character
  - the shortest stretch that reaches a goal
  - the smallest window that contains a pattern
  - the longest run of one letter if you may change up to k answers
- The Java traps: `long` sums, using a `char` as an array index, choosing between an `int[]` of counts and a
  `HashMap`, and why the window breaks on negative numbers.

**How the problems were chosen.** We checked these public lists: the Tech Interview Handbook's array, string and
practice-plan pages, GeeksforGeeks' sliding-window list, the NeetCode problem list and the USACO Guide's
two-pointer module.

- Three problems appeared in three lists each: the smallest window containing a pattern, the longest stretch
  without repeats, and the shortest stretch reaching a total.
- The replacements-within-a-budget problem appeared in two.

The problems below are written for this site.

## The idea: reuse the previous window

A brute force looks at every stretch `[i, j]` and recomputes something about it. That is O(n²) stretches, or more
when the recomputing has a cost of its own. A sliding window updates the answer as one element enters on the right
and another leaves on the left. Each element enters once and leaves at most once, so the whole pass costs O(n).

**Fixed window of length k.** Add the element that enters. Once the window holds more than k elements, subtract the
one that leaves.

**Variable window.** It works only when the condition is **monotone**: making a broken window longer never fixes
it, and making a valid window shorter never breaks it. "No repeated character" and "at most k changes" are
monotone in this way. With that in place:

```mermaid
flowchart TD
    accTitle: The variable sliding-window loop
    accDescr: For each new right position, add the element at right to the window. While the window breaks the condition, remove the element at left and move left one step. Then record the window if it is the best so far. When right reaches the end, return the best.
    S["left = 0, best = none"] --> R{"right < n?"}
    R -->|no| D["return best"]
    R -->|yes| A["add a[right] to the window"]
    A --> W{"window breaks the condition?"}
    W -->|yes| L["remove a[left], left++"] --> W
    W -->|no| B["record right - left + 1 if it is the best"]
    B --> N["right++"] --> R
```

`right` moves n times and `left` moves at most n times in total, so the inner `while` adds O(n) over the whole run,
not per step. Interviewers often ask why a loop inside a loop is still linear: this is the reason.

The "shortest" problems turn the loop round. While the window **meets** the goal, record it and shrink, because a
shorter valid window may exist.

## Problem 1: the best total over k days in a row

**Problem.** Given the minutes a learner studied each day, find the largest total over any k consecutive days.

**Brute force:** sum each of the n - k + 1 windows from scratch, O(n·k). **Fixed window:** keep a running sum, add
the day entering and subtract the day leaving: O(n) time and O(1) space. Prefix sums from the earlier lesson give
the same O(n), but need O(n) extra space.

**Java traps.** Keep the sum in a `long`, since many `int` values can overflow an `int` total. Ask what to return
when k is larger than the number of days: the worked example assumes 1 ≤ k ≤ n.

## Problem 2: the longest stretch without a repeated character

**Problem.** Find the length of the longest run of a string in which no character appears twice.

**Brute force:** check every substring with a set, O(n³), or O(n²) if each start extends one character at a time
and stops at the first repeat.

**Sliding window.** Remember the last index where each character was seen. When the character at `right` was last
seen **inside** the window, at `prev ≥ left`, jump `left` to `prev + 1`. The check `prev >= left` matters: a
character last seen before the window started is not a repeat. O(n) time.

**Java notes.**

- `Map.put` returns the previous value for the key, or `null` if there was none. That saves a separate `get`.
- `Map<Character, Integer>` boxes every character and index. If the input is known to be ASCII, an `int[128]` of
  last positions does the same job with no boxing and O(1) space. Ask about the alphabet before choosing.

## Problem 3: the shortest stretch that reaches a goal

**Problem.** Given minutes per day, all zero or more, find the fewest consecutive days whose total is at least
`goal`. Return 0 if no stretch reaches it.

**Brute force:** for each start, extend until the total reaches the goal, O(n²).

**Variable window, shrinking while valid.** Add `a[right]`. While the sum is at least `goal`, record the length,
then subtract `a[left]` and move `left`. O(n) time and O(1) space.

**Trap: negative values.** The loop relies on "a shorter window has a smaller or equal sum". With negative values,
removing an element can **raise** the sum, so shrinking may throw away the answer. Say this in the interview. For
negative values, use prefix sums with another structure instead; that is beyond this lesson.

## Problem 4: the smallest window containing a pattern

**Problem.** Find the shortest substring of `text` that contains every character of `pattern`, repeats included.
If `pattern` has two `s` characters, the window needs two as well.

**Brute force:** check every substring's character counts, O(n²) substrings, each with its own counting cost.

**Variable window with a `missing` counter.** Fill `need[c]` with the pattern's counts and set
`missing = pattern.length()`.

- **Add on the right:** decrement `need[c]`. If it was positive before, a needed character arrived, so `missing--`.
- **While `missing == 0`:** record the window. Then remove the character on the left by incrementing its count. If
  the count becomes positive, the window now lacks it, so `missing++`.

Comparing two count arrays at every step would cost O(alphabet) per step. The `missing` counter makes each step
O(1), so the whole run is O(n + m) for text length n and pattern length m. Return the substring once at the end,
not on every improvement.

**Java traps.**

- `need[text.charAt(i)]` uses the `char` as an `int` index. That is fine for `int[128]` only if every character is
  ASCII; otherwise it throws `ArrayIndexOutOfBoundsException`. Use a `HashMap<Character, Integer>` or a larger
  array for other input.
- `String.substring(begin, end)` excludes `end`.

## Problem 5: the longest run of one letter with at most k changes

**Problem.** A string of capital letters records a learner's quiz answers. You may change up to k of them. How long
can the longest run of one repeated letter be?

**Brute force:** for every start and end, check whether the length minus the most common letter's count is at most
k. That is O(n²) with running counts.

**Variable window.** Keep `count[26]` and `maxCount`, the highest count seen so far. A window is fine when
`length - maxCount ≤ k`, because the other letters are the ones you would change. When it is not fine, shrink.

The surprising part: `maxCount` is **never lowered** when the window shrinks, so it can be out of date. That is
still correct:

- The window can only grow past the best length found so far when some letter's count in the **current** window
  passes the old `maxCount`.
- Until then the window only slides, so an out-of-date value never produces a wrong answer.

The random check in the worked example compares this against the brute force. O(n) time and O(1) space.

**Java trap.** `answers.charAt(i) - 'A'` turns a `char` into an index from 0 to 25. It assumes capital A to Z: a
lower-case letter gives an index past 25 and throws.

## Worked example

`SlidingWindow.java` solves the five problems. For problems 2 to 5 it also compares the fast answer with a brute
force on 500 random inputs each.

```java
import java.util.*;

public class SlidingWindow {
    // 1. Fixed window: the best total over k consecutive days. Add the day entering, subtract the day leaving.
    //    O(n) time, O(1) space (the brute force re-adds k values per window: O(n * k)).
    static long bestWindow(int[] minutes, int k) {
        long sum = 0, best = Long.MIN_VALUE;
        for (int i = 0; i < minutes.length; i++) {
            sum += minutes[i];
            if (i >= k) sum -= minutes[i - k];
            if (i >= k - 1) best = Math.max(best, sum);
        }
        return best;
    }

    // 2. Longest stretch without a repeated character. When s[right] was last seen inside the window,
    //    jump left past it. O(n) time, O(1) space for a fixed alphabet (here: any char, via a map).
    static int longestNoRepeat(String s) {
        Map<Character, Integer> lastSeen = new HashMap<>();
        int best = 0, left = 0;
        for (int right = 0; right < s.length(); right++) {
            Integer prev = lastSeen.put(s.charAt(right), right);
            if (prev != null && prev >= left) left = prev + 1;
            best = Math.max(best, right - left + 1);
        }
        return best;
    }

    // 3. Shortest stretch of days whose minutes reach a goal (all values positive). Grow right; while the
    //    goal is met, record the length and shrink from the left. O(n) time, O(1) space. 0 if impossible.
    static int shortestReaching(int[] minutes, int goal) {
        long sum = 0;
        int best = Integer.MAX_VALUE, left = 0;
        for (int right = 0; right < minutes.length; right++) {
            sum += minutes[right];
            while (sum >= goal) {
                best = Math.min(best, right - left + 1);
                sum -= minutes[left++];
            }
        }
        return best == Integer.MAX_VALUE ? 0 : best;
    }

    // 4. Smallest window of text containing every character of pattern (with repeats). `missing` counts the
    //    pattern characters the window still lacks. O(n + m) time, O(1) space for 128 ASCII counts.
    static String smallestCovering(String text, String pattern) {
        if (pattern.isEmpty()) return "";
        int[] need = new int[128];
        for (char c : pattern.toCharArray()) need[c]++;
        int missing = pattern.length(), left = 0, bestStart = 0, bestLen = Integer.MAX_VALUE;
        for (int right = 0; right < text.length(); right++) {
            if (need[text.charAt(right)]-- > 0) missing--;        // this character was still needed
            while (missing == 0) {
                if (right - left + 1 < bestLen) { bestLen = right - left + 1; bestStart = left; }
                if (++need[text.charAt(left++)] > 0) missing++;    // dropping a needed character
            }
        }
        return bestLen == Integer.MAX_VALUE ? "" : text.substring(bestStart, bestStart + bestLen);
    }

    // 5. Longest stretch of one answer letter if you may change at most k answers. A window is fine when
    //    length - (count of its most common letter) <= k. maxCount never needs to go down: only a window
    //    with a larger maxCount can beat the best length found so far. O(n) time, O(1) space.
    static int longestWithChanges(String answers, int k) {
        int[] count = new int[26];
        int left = 0, maxCount = 0, best = 0;
        for (int right = 0; right < answers.length(); right++) {
            maxCount = Math.max(maxCount, ++count[answers.charAt(right) - 'A']);
            while (right - left + 1 - maxCount > k) count[answers.charAt(left++) - 'A']--;
            best = Math.max(best, right - left + 1);
        }
        return best;
    }

    // Brute forces, for checking only.
    static int longestNoRepeatBrute(String s) {
        int best = 0;
        for (int i = 0; i < s.length(); i++)
            for (int j = i; j < s.length(); j++) {
                Set<Character> seen = new HashSet<>();
                boolean ok = true;
                for (int x = i; x <= j && ok; x++) ok = seen.add(s.charAt(x));
                if (ok) best = Math.max(best, j - i + 1);
            }
        return best;
    }
    static int shortestReachingBrute(int[] a, int goal) {
        int best = 0;
        for (int i = 0; i < a.length; i++) {
            long sum = 0;
            for (int j = i; j < a.length; j++)
                if ((sum += a[j]) >= goal) { if (best == 0 || j - i + 1 < best) best = j - i + 1; break; }
        }
        return best;
    }
    static int smallestCoveringBruteLength(String text, String pattern) {
        int best = Integer.MAX_VALUE;
        for (int i = 0; i < text.length(); i++)
            for (int j = i; j < text.length(); j++) {
                int[] need = new int[128];
                for (char c : pattern.toCharArray()) need[c]++;
                for (int x = i; x <= j; x++) need[text.charAt(x)]--;
                boolean covers = true;
                for (int n : need) if (n > 0) { covers = false; break; }
                if (covers) { best = Math.min(best, j - i + 1); break; }
            }
        return best == Integer.MAX_VALUE ? 0 : best;
    }
    static int longestWithChangesBrute(String s, int k) {
        int best = 0;
        for (int i = 0; i < s.length(); i++) {
            int[] count = new int[26];
            int max = 0;
            for (int j = i; j < s.length(); j++) {
                max = Math.max(max, ++count[s.charAt(j) - 'A']);
                if (j - i + 1 - max <= k) best = Math.max(best, j - i + 1);
            }
        }
        return best;
    }

    public static void main(String[] args) {
        int[] week = {30, 0, 45, 20, 15, 60, 10};
        System.out.println("1 best 3-day total in " + Arrays.toString(week) + ": " + bestWindow(week, 3)
                + ", best 1-day: " + bestWindow(week, 1) + ", whole week: " + bestWindow(week, 7));
        System.out.println("2 longest without repeats: \"learnjava\" " + longestNoRepeat("learnjava")
                + ", \"aaaa\" " + longestNoRepeat("aaaa") + ", \"\" " + longestNoRepeat("")
                + ", \"lesson plan\" " + longestNoRepeat("lesson plan"));
        System.out.println("3 shortest stretch reaching 80 in " + Arrays.toString(week) + ": " + shortestReaching(week, 80)
                + ", reaching 1,000: " + shortestReaching(week, 1_000) + ", reaching 60: " + shortestReaching(week, 60));
        System.out.println("4 smallest window of \"streams and maps\" covering \"sam\": \"" + smallestCovering("streams and maps", "sam")
                + "\", covering \"ssa\": \"" + smallestCovering("streams and maps", "ssa")
                + "\", covering \"zz\": \"" + smallestCovering("streams and maps", "zz") + "\"");
        System.out.println("5 longest run with 1 change in \"BBABCBB\": " + longestWithChanges("BBABCBB", 1)
                + ", with 2 changes in \"CABACA\": " + longestWithChanges("CABACA", 2)
                + ", with 0 changes in \"ABBBCC\": " + longestWithChanges("ABBBCC", 0));

        Random r = new Random(11);
        boolean ok2 = true, ok3 = true, ok4 = true, ok5 = true;
        for (int t = 0; t < 500; t++) {
            StringBuilder sb = new StringBuilder();
            for (int i = r.nextInt(14); i > 0; i--) sb.append((char) ('A' + r.nextInt(4)));
            String s = sb.toString();
            ok2 &= longestNoRepeat(s) == longestNoRepeatBrute(s);
            int k = r.nextInt(3);
            ok5 &= longestWithChanges(s, k) == longestWithChangesBrute(s, k);
            String p = s.isEmpty() ? "A" : "" + s.charAt(r.nextInt(s.length())) + (char) ('A' + r.nextInt(4));
            ok4 &= smallestCovering(s, p).length() == smallestCoveringBruteLength(s, p);
            int[] a = r.ints(r.nextInt(12), 1, 20).toArray();
            int goal = 1 + r.nextInt(60);
            ok3 &= shortestReaching(a, goal) == shortestReachingBrute(a, goal);
        }
        System.out.println("  500 random cases each, matches brute force: 2 " + ok2 + ", 3 " + ok3 + ", 4 " + ok4 + ", 5 " + ok5);
    }
}
```

Output on JDK 25 (the same on JDK 21):

```text
1 best 3-day total in [30, 0, 45, 20, 15, 60, 10]: 95, best 1-day: 60, whole week: 180
2 longest without repeats: "learnjava" 6, "aaaa" 1, "" 0, "lesson plan" 7
3 shortest stretch reaching 80 in [30, 0, 45, 20, 15, 60, 10]: 3, reaching 1,000: 0, reaching 60: 1
4 smallest window of "streams and maps" covering "sam": "ams", covering "ssa": "streams", covering "zz": ""
5 longest run with 1 change in "BBABCBB": 4, with 2 changes in "CABACA": 5, with 0 changes in "ABBBCC": 3
  500 random cases each, matches brute force: 2 true, 3 true, 4 true, 5 true
```

What to notice:

- **Line 1:** the best 3-day window is 20 + 15 + 60 = 95. With k = 7, the window is the whole week.
- **Line 2:** `"lesson plan"` gives 7, from `"son pla"`. The space is a character too.
- **Line 3:** a single day of 60 reaches 60, so the answer is 1. A goal of 1,000 is never reached, so the answer
  is 0.
- **Line 4:** for `"ssa"` the window must hold two `s` characters, so the answer grows from `"ams"` to the whole
  word `"streams"`.
- **Line 5:** in `"CABACA"`, changing the `B` and the second `C` gives five `A`s in a row.

## Common mistakes

- Using a variable window when the condition is not monotone, for example sums with negative values.
- Recomputing the whole window at each step, which turns O(n) back into O(n·k) or O(n²).
- In problem 2, moving `left` back to a repeat seen **before** the window: `left` must never move left.
- In problems 3 and 4, shrinking once with `if` instead of **while** the window stays valid, which misses shorter
  windows.
- Calling `substring` for every improvement instead of remembering the start and length.
- Using a `char` as an array index without checking the alphabet.

## Complexity summary

| Problem | Brute force | Sliding window | Extra space |
|---|---|---|---|
| Best total over k days in a row | O(n·k) | O(n) | O(1) |
| Longest stretch without repeats | O(n²) | O(n) | O(alphabet) |
| Shortest stretch reaching a goal (values ≥ 0) | O(n²) | O(n) | O(1) |
| Smallest window containing a pattern | O(n²) substrings, plus counting | O(n + m) | O(alphabet) |
| Longest run with at most k changes | O(n²) | O(n) | O(26) |

## Practice and self-review

1. Change `longestNoRepeat` to use an `int[128]` instead of a map. What should the array start filled with?
2. Change `smallestCovering` so it ignores case. Where does the change go?
3. Why does `shortestReaching` give a wrong answer for `[5, -10, 20]` and a goal of 15? Trace it.
4. The Practice room exercise for this lesson asks for the longest study streak if up to k missed days may be
   forgiven.

Self-review: for each problem, state the condition the window keeps, and why making a broken window longer never
fixes it.

## References

- [Map (JDK 25 API): put returns the previous value](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/Map.html)
- [HashMap (JDK 25 API)](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/HashMap.html)
- [String (JDK 25 API): charAt, substring](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/lang/String.html)
- [Arrays (JDK 25 API): toString](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/Arrays.html)
- [JLS 25, 4.2.2: Integer Operations (no overflow indication)](https://docs.oracle.com/javase/specs/jls/se25/html/jls-4.html#jls-4.2.2)
- [JLS 25, 15.10.4: Run-Time Evaluation of Array Access Expressions (ArrayIndexOutOfBoundsException)](https://docs.oracle.com/javase/specs/jls/se25/html/jls-15.html#jls-15.10.4)
- Lists used only to choose and rank the problems: [Tech Interview Handbook: arrays](https://www.techinterviewhandbook.org/algorithms/array/),
  [strings](https://www.techinterviewhandbook.org/algorithms/string/) and
  [practice plan](https://www.techinterviewhandbook.org/best-practice-questions/);
  [GeeksforGeeks: sliding-window problems](https://www.geeksforgeeks.org/dsa/top-problems-on-sliding-window-technique-for-interviews/);
  [NeetCode problem list](https://github.com/neetcode-gh/leetcode);
  [USACO Guide: two pointers](https://usaco.guide/silver/two-pointers)
