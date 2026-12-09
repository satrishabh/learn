**Baseline:** Java 25; everything here also works on Java 21. **Prerequisites:** "Stacks: brackets, minimum stack,
postfix evaluation and a queue from two stacks" in this topic.

## What you will learn

- What a monotonic stack is, and the signal in a problem that calls for one: "for each item, find the nearest item
  to the left or right that is bigger or smaller".
- Three problems, each with its brute force, the stack solution and both costs:
  - days until a higher value (usually asked with temperatures)
  - the span of each day (usually asked with stock prices)
  - the largest rectangle under a bar chart
- Why a loop with a `while` inside is still O(n) here.
- The Java traps: storing values instead of indices, `<` against `<=` with repeated values, and an `int` area that
  overflows.

**How the problems were chosen.** For the stack lessons we checked the Tech Interview Handbook's stack and
practice-plan pages, GeeksforGeeks' stack interview list and its monotonic-stack page, the NeetCode problem list and
the USACO Guide's stack module.

- The largest rectangle under a bar chart appeared on four of these pages.
- Days until a higher value and the span of each day appeared on two each, and so did removing digits to make the
  smallest number, which is this lesson's practice exercise.

The problems below are written for this site.

## The idea

A monotonic stack keeps its elements in sorted order from bottom to top. Before pushing a new item, you pop every
item that would break the order. The pop is the useful moment: **the new item is the first one, to the right of each
popped item, that is bigger (or smaller) than it**.

```mermaid
flowchart TD
    accTitle: The monotonic stack loop
    accDescr: For each index i from left to right, while the stack is not empty and the value at i beats the value at the top index, pop the top index and record that i answers it. Then push i. Indices still on the stack at the end have no answer.
    A["next index i"] --> B{"stack not empty and v[i] beats v[top]?"}
    B -->|yes| C["pop top: i is its answer"]
    C --> B
    B -->|no| D["push i"]
    D --> A
    D -.->|"after the last i"| E["indices left on the stack have no answer"]
```

Four variants, one loop:

| You want, for each item | Scan | Keep on the stack | Pop while the new value is |
|---|---|---|---|
| the next bigger item to the right | left to right | decreasing values | `>` the top |
| the next smaller item to the right | left to right | increasing values | `<` the top |
| the previous bigger item to the left | left to right | decreasing values | `>=` the top; then the top is the answer |
| the previous smaller item to the left | left to right | increasing values | `<=` the top; then the top is the answer |

Whether to pop on equal values depends on the problem's wording for ties: "higher" or "at least as high". Decide it
out loud; it is the most common bug in these problems.

**Why it is O(n).** The `while` loop sits inside the `for` loop, but each index is pushed once and popped at most
once over the whole run. So the total work is at most 2n stack operations: O(n) time, and O(n) space for the stack.
Interviewers often ask you to explain this. Say "each index is pushed and popped at most once".

**Store indices, not values.** The answers here are distances and widths, so you need positions. With an index on
the stack you can still read its value as `v[index]`.

## Problem 1: days until a higher value

**Problem.** `minutes[i]` is how long a learner studied on day `i`. For each day, how many days until they study
**more** than that day? Use 0 if that never happens.

**Brute force:** for each day, scan forward to the first bigger value. O(n²) time in the worst case (a falling
sequence), O(1) extra space.

**Monotonic stack.** Scan left to right. The stack holds the days still waiting for a higher value; their values
decrease from bottom to top. When day `i` is higher than the top, it answers that day: `answer[top] = i - top`. Keep
popping while it is higher, then push `i`. Days left on the stack at the end keep 0. O(n) time, O(n) space.

Equal values do not answer each other, because the problem says "more". So pop on `>` only: in the worked example,
the two 45s both get 0.

## Problem 2: the span of each day

**Problem.** `visitors[i]` is the number of visitors to a lesson on day `i`. The span of day `i` is the number of
consecutive days ending on day `i` (including it) whose count is **at most** day `i`'s count.

**Brute force:** walk left from each day while the counts are at most today's. O(n²) time in the worst case (a
rising sequence), O(1) extra space.

**Monotonic stack.** The span ends at the previous day with a **greater** count. So pop every index whose count is
`<=` today's; the top left over is that previous greater day, and the span is `i - top`. If the stack is empty, the
span is `i + 1`. Push `i`. O(n) time, O(n) space.

**The tie trap.** Popping on `<` instead of `<=` leaves an equal count on the stack, and the span stops there. Line 2
of the worked example shows it: the second 85 should have a span of 7 (every day after the first day's 100), but
popping on `<` gives 1.

## Problem 3: the largest rectangle under a bar chart

**Problem.** `h[i]` is the height of bar `i` in a bar chart where every bar is one unit wide. Find the area of the
largest rectangle that fits inside the chart.

**Brute force:** for each start bar, extend to the right, keeping the minimum height so far; the area is that
minimum times the width. O(n²) time, O(1) extra space. (Checking every pair and rescanning for the minimum is O(n³).)

**Monotonic stack.** The best rectangle that uses bar `b` at its full height stretches left and right until it
meets a lower bar. Keep indices with **increasing** heights. When bar `i` is not taller than the top, the top bar
has found its right edge (`i`), and the index below it on the stack is its left edge. So its rectangle is
`h[bar] * (i - left - 1)`. A bar of height 0 after the end pops everything that is left. O(n) time, O(n) space.

For `[2, 1, 5, 6, 2, 3]` the answer is 10: the bars of 5 and 6, at height 5.

**Java traps.**

- **Overflow.** With heights up to 10⁹ and many bars, `h[bar] * width` can pass `Integer.MAX_VALUE`. Integer
  multiplication that overflows keeps only "the low-order bits of the mathematical product" (JLS 15.17.1), with no
  exception. Line 3 of the worked example shows three bars of 1,000,000,000: the `int` version reports 2000000000,
  the `long` version 3000000000. Cast **before** multiplying: in `(long) h[bar] * width` the `long` operand promotes
  the other to `long` (JLS 5.6). `(long) (h[bar] * width)` casts an already-wrong result.
- **Boxing.** This version uses an `int[]` with a `top` pointer as the stack. It avoids boxing every index into an
  `Integer`, and it is a good thing to mention when the input is large. `ArrayDeque<Integer>` is fine for clarity.

## Worked example

`MonotonicStacks.java` solves the three problems, shows the tie and overflow traps, checks all three against their
brute force on 2,000 random arrays with many repeated values, and runs two inputs of 200,000 values that would take
the brute force billions of steps.

```java
import java.util.ArrayDeque;
import java.util.Arrays;
import java.util.Deque;
import java.util.Random;

public class MonotonicStacks {
    // Problem 1: for each day, how many days until a strictly higher value (0 if none).
    // The stack holds indices of days still waiting; their values decrease from bottom to top.
    static int[] daysUntilHigher(int[] v) {
        int[] answer = new int[v.length];
        Deque<Integer> waiting = new ArrayDeque<>();
        for (int i = 0; i < v.length; i++) {
            while (!waiting.isEmpty() && v[i] > v[waiting.peek()]) {
                int day = waiting.pop();
                answer[day] = i - day;            // day i is the first higher one for `day`
            }
            waiting.push(i);
        }
        return answer;                            // days left on the stack keep 0
    }

    static int[] daysUntilHigherBrute(int[] v) {
        int[] answer = new int[v.length];
        for (int i = 0; i < v.length; i++)
            for (int j = i + 1; j < v.length; j++)
                if (v[j] > v[i]) { answer[i] = j - i; break; }
        return answer;
    }

    // Problem 2: span = number of consecutive days ending today whose value is <= today's.
    // The stack keeps indices of days with a value greater than everything after them.
    static int[] span(int[] v, boolean popEqual) {
        int[] answer = new int[v.length];
        Deque<Integer> greater = new ArrayDeque<>();
        for (int i = 0; i < v.length; i++) {
            while (!greater.isEmpty() && (popEqual ? v[greater.peek()] <= v[i] : v[greater.peek()] < v[i])) greater.pop();
            answer[i] = greater.isEmpty() ? i + 1 : i - greater.peek();
            greater.push(i);
        }
        return answer;
    }

    static int[] spanBrute(int[] v) {
        int[] answer = new int[v.length];
        for (int i = 0; i < v.length; i++) {
            int j = i;
            while (j >= 0 && v[j] <= v[i]) j--;
            answer[i] = i - j;
        }
        return answer;
    }

    // Problem 3: the largest rectangle under a bar chart. The stack holds indices of bars with
    // increasing heights. When a lower bar arrives, each taller bar popped has found its right edge,
    // and the bar below it on the stack is its left edge.
    static long largestRectangle(int[] h) {
        int[] stack = new int[h.length + 1];       // an int array as the stack: no boxing
        int top = -1;
        long best = 0;
        for (int i = 0; i <= h.length; i++) {
            int height = i == h.length ? 0 : h[i];  // a 0-height bar at the end empties the stack
            while (top >= 0 && h[stack[top]] >= height) {
                int bar = stack[top--];
                int left = top >= 0 ? stack[top] : -1;
                long area = (long) h[bar] * (i - left - 1);
                best = Math.max(best, area);
            }
            stack[++top] = i;
        }
        return best;
    }

    static long largestRectangleBrute(int[] h) {
        long best = 0;
        for (int i = 0; i < h.length; i++) {
            int min = Integer.MAX_VALUE;
            for (int j = i; j < h.length; j++) {
                min = Math.min(min, h[j]);
                best = Math.max(best, (long) min * (j - i + 1));
            }
        }
        return best;
    }

    static int largestRectangleIntArea(int[] h) {   // the same algorithm with an int area: overflows
        int[] stack = new int[h.length + 1];
        int top = -1, best = 0;
        for (int i = 0; i <= h.length; i++) {
            int height = i == h.length ? 0 : h[i];
            while (top >= 0 && h[stack[top]] >= height) {
                int bar = stack[top--];
                int left = top >= 0 ? stack[top] : -1;
                best = Math.max(best, h[bar] * (i - left - 1));
            }
            stack[++top] = i;
        }
        return best;
    }

    public static void main(String[] args) {
        int[] minutes = {30, 25, 40, 35, 20, 45, 45, 10};
        System.out.println("1 minutes " + Arrays.toString(minutes));
        System.out.println("  days until more " + Arrays.toString(daysUntilHigher(minutes)));

        int[] visitors = {100, 80, 60, 70, 60, 75, 85, 85};
        System.out.println("2 visitors " + Arrays.toString(visitors));
        System.out.println("  span          " + Arrays.toString(span(visitors, true)));
        System.out.println("  span, pop <   " + Arrays.toString(span(visitors, false)) + "  <- wrong on the repeated 85");

        int[] bars = {2, 1, 5, 6, 2, 3};
        System.out.println("3 bars " + Arrays.toString(bars) + " largest rectangle " + largestRectangle(bars));
        int[] tall = {1_000_000_000, 1_000_000_000, 1_000_000_000};
        System.out.println("  three bars of 1,000,000,000: long area " + largestRectangle(tall) + ", int area " + largestRectangleIntArea(tall));

        Random random = new Random(42);
        boolean p1 = true, p2 = true, p3 = true;
        for (int t = 0; t < 2000; t++) {
            int[] a = random.ints(random.nextInt(12), 0, 6).toArray();   // small values: many duplicates
            p1 &= Arrays.equals(daysUntilHigher(a), daysUntilHigherBrute(a));
            p2 &= Arrays.equals(span(a, true), spanBrute(a));
            p3 &= largestRectangle(a) == largestRectangleBrute(a);
        }
        System.out.println("4 2,000 random cases: days until higher " + p1 + ", span " + p2 + ", largest rectangle " + p3);

        int n = 200_000;
        int[] falling = new int[n];
        for (int i = 0; i < n; i++) falling[i] = n - i;
        int[] rising = new int[n];
        for (int i = 0; i < n; i++) rising[i] = i + 1;
        System.out.println("5 n = 200,000: falling days-until-higher last " + daysUntilHigher(falling)[n - 1]
                + ", rising largest rectangle " + largestRectangle(rising));
    }
}
```

Output on JDK 25 (the same on JDK 21):

```text
1 minutes [30, 25, 40, 35, 20, 45, 45, 10]
  days until more [2, 1, 3, 2, 1, 0, 0, 0]
2 visitors [100, 80, 60, 70, 60, 75, 85, 85]
  span          [1, 1, 1, 2, 1, 4, 6, 7]
  span, pop <   [1, 1, 1, 2, 1, 4, 6, 1]  <- wrong on the repeated 85
3 bars [2, 1, 5, 6, 2, 3] largest rectangle 10
  three bars of 1,000,000,000: long area 3000000000, int area 2000000000
4 2,000 random cases: days until higher true, span true, largest rectangle true
5 n = 200,000: falling days-until-higher last 0, rising largest rectangle 10000100000
```

What to notice:

- **Line 1:** day 0 (30 minutes) waits 2 days for 40. The two 45s and the final 10 never see a higher day, so they
  stay 0.
- **Line 2:** the span of 75 is 4 (60, 70, 60, 75), and the second 85 reaches back to day 1. Popping on `<` stops at
  the first 85.
- **Line 3:** 10 for the sample chart, and an `int` area of 2000000000 where the right answer is 3000000000.
- **Line 4:** random arrays of values 0 to 5 have many ties, which is where wrong comparisons show up.
- **Line 5:** a falling sequence is the worst case for the brute force of problem 1, and a rising one for problem 3.
  The stack versions handle 200,000 values at once.

## Common mistakes

- Pushing values instead of indices, then having no way to compute a distance or a width.
- Choosing `<` or `<=` without reading the tie rule in the problem.
- Forgetting the items left on the stack at the end: they have no answer (problem 1), or still need their area
  (problem 3; the 0-height bar handles that).
- Computing the width as `i - left` instead of `i - left - 1`.
- Multiplying two `int` values for an area and casting the result.

## Complexity summary

| Problem | Brute force | With a monotonic stack | Extra space |
|---|---|---|---|
| Days until a higher value | O(n²) | O(n) | O(n) |
| Span of each day | O(n²) | O(n) | O(n) |
| Largest rectangle | O(n²) | O(n) | O(n) |

## Practice and self-review

1. Change `daysUntilHigher` to treat the list as circular: after the last day, keep looking from day 0. (Hint: scan
   the indices twice.)
2. Write "the previous smaller value" for each day, using the table above, and test it with repeated values.
3. Use problem 3 to find the largest rectangle of 1s in a grid of 0s and 1s: treat each row as the base of a bar
   chart.
4. The Practice room exercise for this lesson asks you to remove k digits from a number to make it as small as
   possible.

Self-review: can you explain in two sentences why the nested loop in problem 1 is O(n)?

## References

- [Deque (JDK 25 API): push, pop and peek are the Stack equivalents](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/Deque.html)
- [ArrayDeque (JDK 25 API): amortized constant time, likely faster than Stack](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/ArrayDeque.html)
- [JLS 25, 15.17.1: Multiplication Operator * (integer overflow keeps the low-order bits)](https://docs.oracle.com/javase/specs/jls/se25/html/jls-15.html#jls-15.17.1)
- [JLS 25, 5.6: Numeric Contexts (a long operand promotes the other to long)](https://docs.oracle.com/javase/specs/jls/se25/html/jls-5.html#jls-5.6)
- Lists used only to choose and rank the problems: [Tech Interview Handbook: stack](https://www.techinterviewhandbook.org/algorithms/stack/)
  and [practice plan](https://www.techinterviewhandbook.org/best-practice-questions/);
  [GeeksforGeeks: stack interview problems](https://www.geeksforgeeks.org/dsa/top-50-problems-on-stack-data-structure-asked-in-interviews/)
  and [monotonic stack](https://www.geeksforgeeks.org/dsa/introduction-to-monotonic-stack-2/);
  [NeetCode problem list](https://github.com/neetcode-gh/leetcode);
  [USACO Guide: stacks](https://usaco.guide/gold/stacks)
