**Baseline:** Java 25; everything here also works on Java 21. **Prerequisites:** "Recursion and backtracking: the
call stack, StackOverflowError, subsets, permutations and pruning" in this topic.

## What you will learn

- When dynamic programming applies: a problem that splits into smaller problems that repeat.
- Memoisation (top-down) and tabulation (bottom-up), and why `HashMap.computeIfAbsent` is the wrong tool for a
  recursive memo.
- A five-step recipe (state, recurrence, base cases, order, answer) and how to read the cost from it.
- Four classic problems on Learn data: fewest lessons to fill a time slot, counting plans, the 0/1 knapsack, and edit
  distance.

Dynamic programming shows up at work in "did you mean" search suggestions, diff tools, pricing and scheduling, and in
interviews as the family of problems that "looks like recursion but times out".

## When dynamic programming applies

The previous lesson's `fib(30)` made 2,692,537 calls because it solved the same small problems again and again. A
problem suits dynamic programming when it has two properties:

- **Overlapping subproblems:** the recursion asks the same question many times.
- **Optimal substructure:** the best answer to the whole problem is built from best answers to smaller ones.

Store each answer the first time it is computed, and every later request costs O(1).

## Top-down: memoisation

Keep the recursion and add a memo. The first call for each n computes the value; every later call returns it:

```java
static long fibMemo(int n) {
    memoCalls++;
    if (n < 2) return n;
    if (memo[n] != 0) return memo[n];               // answered before
    return memo[n] = fibMemo(n - 1) + fibMemo(n - 2);
}
```

`fibMemo(50)` makes 99 calls (2n - 1) instead of tens of billions (line 1). The recursion tree collapses into a chain of
subproblems, each solved once:

```mermaid
flowchart LR
  f5["fib(5)"] --> f4["fib(4)"]
  f5 -.->|memo| f3["fib(3)"]
  f4 --> f3
  f4 -.->|memo| f2["fib(2)"]
  f3 --> f2
  f3 --> f1a["fib(1)"]
  f2 --> f1["fib(1)"]
  f2 --> f0["fib(0)"]
```

A `HashMap` is a natural memo when the keys are not small integers, but do not write
`cache.computeIfAbsent(n, k -> fib(k - 1) + fib(k - 2))`. The mapping function then adds entries to the same map while
`computeIfAbsent` is still running. The `Map` interface says "the mapping function should not modify this map during
computation", and `HashMap`'s version "will, on a best-effort basis, throw a `ConcurrentModificationException`" when
it detects that, which is what line 2 shows. Use `get`, compute, then `put` instead.

Memoisation keeps the recursion's stack depth, so a deep problem can still end in `StackOverflowError`.

## Bottom-up: tabulation

Tabulation fills a table from the smallest subproblems upwards, with loops and no recursion. Each entry only reads
entries that are already filled. When an entry needs only the last few, keep just those:

```java
static long fibTable(int n) {
    long prev = 0, cur = 1;
    if (n == 0) return 0;
    for (int i = 2; i <= n; i++) { long next = prev + cur; prev = cur; cur = next; }
    return cur;
}
```

That is O(n) time and O(1) space, with no stack depth to worry about.

## A recipe

1. **State:** what a subproblem is, such as "the fewest lessons that fill t minutes".
2. **Recurrence:** how a state's answer follows from smaller states.
3. **Base cases:** the answers you know directly, such as 0 lessons for 0 minutes.
4. **Order:** fill the states so that each one's inputs are ready.
5. **Answer:** which entry (or which best entry) is the result.

The cost is the number of states times the work per state. The space is the table, often reducible to one or two rows.

## Fewest lessons: when greedy is wrong

Lessons are 1, 30 or 40 minutes long. What is the fewest number of lessons that fill exactly 60 minutes? Greedy takes
the longest lesson that fits each time: 40, then twenty 1-minute lessons, 21 in all. Dynamic programming tries every
last lesson for every t from 1 to 60, `best[t] = 1 + min(best[t - length])`, and finds 30 + 30, 2 lessons (line 3).
That is O(target × lengths) time and O(target) space.

## Counting: sets or orders?

How many ways can 10, 15 and 20-minute lessons fill 60 minutes? `ways[t] += ways[t - length]` answers both questions,
and only the loop order differs:

- **Lengths in the outer loop** counts each set of lessons once: 7 (line 4). Each length is added in turn, so a plan
  is built in one fixed order.
- **Minutes in the outer loop** tries every length as the last lesson for every t, so 10 + 20 and 20 + 10 are counted
  separately: 36 orders.

## The 0/1 knapsack

Each lesson has minutes and points, and each can be taken at most once. What is the most points in 90 minutes? The
state `best[i][b]` is the most points from the first i lessons within b minutes: skip lesson i, or take it and add its
points to `best[i - 1][b - minutes]`. That is O(n × budget) time. Walking back through the table from
`best[n][budget]` recovers which lessons were taken: where the value changed from the row above, the lesson was
taken (line 5: hashing and dp, 120 points).

One row is enough if the minutes are scanned **downwards**, so each update reads values from before this lesson. Scanning
upwards reads values that already include this lesson, so it can take the same lesson again: line 5's upwards
version reports 130, from arrays three times plus hashing, which is not allowed.

## Edit distance

The edit distance between two words is the fewest single-character inserts, deletes and replacements that turn one
into the other. With `d[i][j]` the distance between the first i characters of a and the first j of b:

- `d[i][0] = i` and `d[0][j] = j` (delete or insert everything);
- `d[i][j]` is the smallest of `d[i - 1][j - 1]` (plus 1 if the characters differ), `d[i - 1][j] + 1` and
  `d[i][j - 1] + 1`.

It is O(n × m) time and space, or O(m) with two rows. A search box can suggest the lesson whose name is closest to a
typo: "recurison" is 2 edits from "recursion", because swapping two letters costs two replacements (line 6).

## Common mistakes

- Memoising with a value that can also be a real answer: here 0 marks "not computed", which works because only
  `fib(0)` is 0, and it is a base case.
- Recursive `computeIfAbsent` on a `HashMap` (line 2).
- Scanning the knapsack row upwards and reusing an item (line 5).
- Swapping the loops in a counting problem and counting orders instead of sets (line 4).
- Using greedy without proof that it is optimal (line 3).
- Using `int` for counts that grow fast: the number of plans can overflow even when each length is small.

## Worked example

`DynamicProgramming.java` runs all the methods above on Learn data. Run it with `java DynamicProgramming.java`.

```java
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

public class DynamicProgramming {
    // Top-down: the recursion from the previous lesson, plus a memo of answers already computed.
    static long[] memo;
    static int memoCalls;
    static long fibMemo(int n) {
        memoCalls++;
        if (n < 2) return n;
        if (memo[n] != 0) return memo[n];
        return memo[n] = fibMemo(n - 1) + fibMemo(n - 2);
    }

    // Bottom-up: solve the small cases first; only the last two values are needed.
    static long fibTable(int n) {
        long prev = 0, cur = 1;
        if (n == 0) return 0;
        for (int i = 2; i <= n; i++) { long next = prev + cur; prev = cur; cur = next; }
        return cur;
    }

    static Map<Integer, Long> cache = new HashMap<>();
    static long fibCache(int n) {
        if (n < 2) return n;
        return cache.computeIfAbsent(n, k -> fibCache(k - 1) + fibCache(k - 2));   // modifies the map it is inside
    }

    // Fewest lessons that add up to exactly `target` minutes. best[t] = 1 + min over lengths of best[t - length].
    static int fewestLessons(int[] lengths, int target) {
        int[] best = new int[target + 1];
        Arrays.fill(best, Integer.MAX_VALUE);
        best[0] = 0;
        for (int t = 1; t <= target; t++)
            for (int len : lengths)
                if (len <= t && best[t - len] != Integer.MAX_VALUE)
                    best[t] = Math.min(best[t], best[t - len] + 1);
        return best[target] == Integer.MAX_VALUE ? -1 : best[target];
    }

    static int greedyLessons(int[] lengths, int target) {          // longest lesson that still fits, again and again
        int[] sorted = lengths.clone();
        Arrays.sort(sorted);
        int count = 0;
        for (int i = sorted.length - 1; i >= 0; i--)
            while (sorted[i] <= target) { target -= sorted[i]; count++; }
        return target == 0 ? count : -1;
    }

    // Ways to fill `target` minutes. Lengths in the outer loop: each set of lessons counted once.
    static long plans(int[] lengths, int target) {
        long[] ways = new long[target + 1];
        ways[0] = 1;
        for (int len : lengths)
            for (int t = len; t <= target; t++) ways[t] += ways[t - len];
        return ways[target];
    }

    // Minutes in the outer loop: every order of the same lessons is counted separately.
    static long orders(int[] lengths, int target) {
        long[] ways = new long[target + 1];
        ways[0] = 1;
        for (int t = 1; t <= target; t++)
            for (int len : lengths) if (len <= t) ways[t] += ways[t - len];
        return ways[target];
    }

    // 0/1 knapsack: each lesson at most once, most points within `budget` minutes.
    static int[][] knapsackTable(int[] minutes, int[] points, int budget) {
        int n = minutes.length;
        int[][] best = new int[n + 1][budget + 1];      // best[i][b]: first i lessons, b minutes
        for (int i = 1; i <= n; i++)
            for (int b = 0; b <= budget; b++) {
                best[i][b] = best[i - 1][b];                                  // skip lesson i - 1
                if (minutes[i - 1] <= b)                                      // or take it
                    best[i][b] = Math.max(best[i][b], best[i - 1][b - minutes[i - 1]] + points[i - 1]);
            }
        return best;
    }

    static int knapsackOneRow(int[] minutes, int[] points, int budget, boolean downwards) {
        int[] best = new int[budget + 1];
        for (int i = 0; i < minutes.length; i++)
            if (downwards) { for (int b = budget; b >= minutes[i]; b--) best[b] = Math.max(best[b], best[b - minutes[i]] + points[i]); }
            else           { for (int b = minutes[i]; b <= budget; b++) best[b] = Math.max(best[b], best[b - minutes[i]] + points[i]); }
        return best[budget];
    }

    // Edit distance: fewest single-character inserts, deletes and replacements.
    static int editDistance(String a, String b) {
        int[][] d = new int[a.length() + 1][b.length() + 1];
        for (int i = 0; i <= a.length(); i++) d[i][0] = i;
        for (int j = 0; j <= b.length(); j++) d[0][j] = j;
        for (int i = 1; i <= a.length(); i++)
            for (int j = 1; j <= b.length(); j++) {
                int replace = d[i - 1][j - 1] + (a.charAt(i - 1) == b.charAt(j - 1) ? 0 : 1);
                d[i][j] = Math.min(replace, Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1));
            }
        return d[a.length()][b.length()];
    }

    public static void main(String[] args) {
        memo = new long[51];
        long f = fibMemo(50);
        System.out.println("1 fib(50) = " + f + ": memoised " + memoCalls + " calls, bottom-up " + fibTable(50));

        try {
            System.out.println("2 computeIfAbsent: " + fibCache(20));
        } catch (RuntimeException e) {
            System.out.println("2 computeIfAbsent that calls itself: " + e.getClass().getSimpleName());
        }

        int[] lengths = {1, 30, 40};
        System.out.println("3 fewest lessons for 60 minutes from {1, 30, 40}: greedy " + greedyLessons(lengths, 60)
                + ", dynamic programming " + fewestLessons(lengths, 60));

        int[] slots = {10, 15, 20};
        System.out.println("4 ways to fill 60 minutes from {10, 15, 20}: " + plans(slots, 60) + " sets of lessons, "
                + orders(slots, 60) + " orders");

        String[] names = {"arrays", "hashing", "trees", "graphs", "dp"};
        int[] minutes = {20, 30, 40, 50, 60};
        int[] points = {30, 40, 45, 60, 80};
        int[][] best = knapsackTable(minutes, points, 90);
        List<String> chosen = new ArrayList<>();
        for (int i = names.length, b = 90; i > 0; i--)
            if (best[i][b] != best[i - 1][b]) { chosen.add(0, names[i - 1]); b -= minutes[i - 1]; }
        System.out.println("5 most points in 90 minutes: " + best[names.length][90] + " from " + chosen
                + "; one row downwards " + knapsackOneRow(minutes, points, 90, true)
                + ", one row upwards " + knapsackOneRow(minutes, points, 90, false));

        System.out.println("6 edit distance: recurison -> recursion " + editDistance("recurison", "recursion")
                + ", heep -> heap " + editDistance("heep", "heap") + ", graph -> graphs " + editDistance("graph", "graphs")
                + ", trie -> tree " + editDistance("trie", "tree"));
    }
}
```

Output on JDK 25 (JDK 21 gives the same):

```text
1 fib(50) = 12586269025: memoised 99 calls, bottom-up 12586269025
2 computeIfAbsent that calls itself: ConcurrentModificationException
3 fewest lessons for 60 minutes from {1, 30, 40}: greedy 21, dynamic programming 2
4 ways to fill 60 minutes from {10, 15, 20}: 7 sets of lessons, 36 orders
5 most points in 90 minutes: 120 from [hashing, dp]; one row downwards 120, one row upwards 130
6 edit distance: recurison -> recursion 2, heep -> heap 1, graph -> graphs 1, trie -> tree 1
```

Checking by hand: fib(50) is 12,586,269,025. For line 4, a set 10a + 15b + 20c = 60 needs an even b: b = 0 gives 4 sets,
b = 2 gives 2, and b = 4 gives 1, so 7. For line 5, the allowed sets that fit in 90 minutes include hashing + dp (120),
arrays + hashing + trees (115) and arrays + dp (110); the upwards row's 130 is arrays three times (60 minutes, 90
points) plus hashing (30 minutes, 40 points).

## Practice and self-review

1. Change `fibMemo` to use a `HashMap<Integer, Long>` with `get` and `put`, and confirm it still makes 99 calls.
2. Make `fewestLessons` also return which lessons it used, by storing the last length chosen for each t.
3. Reduce `editDistance` to two rows of `int` and check it gives the same four answers.
4. The Practice room exercise for this lesson asks for the longest common subsequence of two learners' lesson
   histories.

Self-review: what are the state, recurrence and base cases of the 0/1 knapsack, and why does the one-row version scan
downwards?

## References

- [HashMap (JDK 25 API): computeIfAbsent](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/HashMap.html#computeIfAbsent(K,java.util.function.Function))
- [Map (JDK 25 API): computeIfAbsent](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/Map.html#computeIfAbsent(K,java.util.function.Function))
- [ConcurrentModificationException (JDK 25 API)](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/ConcurrentModificationException.html)
- [Arrays (JDK 25 API): fill and sort](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/Arrays.html)
- [Math (JDK 25 API): min and max](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/lang/Math.html)
