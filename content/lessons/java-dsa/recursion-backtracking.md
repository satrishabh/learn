**Baseline:** Java 25; everything here also works on Java 21. **Prerequisites:** "Sorting and searching: classic
sorts, stability, what Arrays.sort uses, and binary search without off-by-one errors" in this topic.

## What you will learn

- How a recursive method works: a base case, a smaller call, and one stack frame per call that is still running.
- Why deep recursion ends in `StackOverflowError`, what decides the limit, and how to avoid it.
- How to count the calls a recursive method makes, and why the naive Fibonacci method needs 2,692,537 calls for
  `fib(30)`.
- Backtracking: the choose, explore, un-choose pattern for subsets and permutations, and pruning that cuts 4,095
  calls to 69.

Recursion shows up at work wherever data is shaped like a tree: course outlines, comment threads, JSON documents,
directory trees and expression parsers. In interviews, subsets, permutations, combination sums and grid searches are
all backtracking problems.

## Recursion: a base case and a smaller problem

A recursive method calls itself on a smaller part of the problem, and stops at a **base case** that it can answer
directly. A Learn course outline is a tree of sections, so its total length is the section's own minutes plus the
totals of its children:

```java
static int totalMinutes(Section s) {
    int total = s.minutes();
    for (Section child : s.children())   // a section with no children is the base case
        total += totalMinutes(child);
    return total;
}
```

Every call gets its own **frame**. The JVM specification says that "a new frame is created each time a method is
invoked" and is destroyed when the invocation completes, normally or by an exception. A frame holds that call's local
variables, so each call has its own `total`. Each thread has a private JVM stack of frames, created with the thread.

```mermaid
flowchart TB
  subgraph stack["Stack while totalMinutes runs on Top-k (top of the stack first)"]
    direction TB
    f4["totalMinutes(Top-k): total = 15"]
    f3["totalMinutes(Heaps): total = 30, waiting"]
    f2["totalMinutes(Trees): total = 55, waiting"]
    f1["totalMinutes(Java DSA): total = 90, waiting"]
    main["main"]
    f4 --> f3 --> f2 --> f1 --> main
  end
```

The cost of a recursive method is the number of calls times the work in each call. The space is the deepest chain of
frames. `totalMinutes` visits each of the n sections once, so it is O(n) time, and it needs one frame per level, so
O(h) stack for an outline of height h.

## How deep can recursion go?

The JVM specification: "If the computation in a thread requires a larger Java Virtual Machine stack than is permitted,
the Java Virtual Machine throws a `StackOverflowError`." The API describes the error as "thrown when a stack overflow
occurs because an application recurses too deeply". It is an `Error`, not an `Exception`.

The limit is set by the thread's stack size, not by a count of calls. The `java` tool's `-Xss` option "sets the thread
stack size". Its default "depends on the platform": 1024 KB on Linux/x64 and macOS/x64, 2048 KB on Linux/Aarch64 and
macOS/Aarch64, and on Windows it "depends on virtual memory". How many calls fit depends on the size of each frame, so the depth varies with the
method, the JDK and even from run to run. Line 2 of the worked example reached about 16,000 calls on the main thread
when this was written.

You can ask for a larger stack for one thread with the `Thread` constructor that takes a `stackSize`. The API warns
that "the virtual machine is free to treat the stackSize parameter as a suggestion", and that on some platforms it
"may have no effect whatsoever". When this was written, on JDK 25 on Windows, asking for 64 MB allowed over four million calls.

A bigger stack only hides the problem. If the depth grows with the input (a linked list, a degenerate tree, a chain
in a graph), rewrite the method as a loop with an explicit `ArrayDeque` stack. The lesson
"Graphs, part 1: adjacency lists, breadth-first and depth-first search, and connected components" did this for
depth-first search.

## Counting calls: when recursion repeats work

The textbook Fibonacci method makes two calls per call:

```java
static int fib(int n) { calls++; return n < 2 ? n : fib(n - 1) + fib(n - 2); }
```

The number of calls for `fib(n)` is 2 × fib(n + 1) - 1, so `fib(30)` makes 2 × 1,346,269 - 1 = 2,692,537 calls (line 3),
and the count grows exponentially with n. The same small values are computed again and again:

```mermaid
flowchart TB
  a["fib(4)"] --> b["fib(3)"]
  a --> c["fib(2)"]
  b --> d["fib(2)"]
  b --> e["fib(1)"]
  d --> f["fib(1)"]
  d --> g["fib(0)"]
  c --> h["fib(1)"]
  c --> i["fib(0)"]
```

`fib(2)` appears twice in this small tree. Storing each answer the first time it is computed (memoisation) makes the
method linear; that is the subject of the next lesson in this topic, on dynamic programming.

## Backtracking: choose, explore, un-choose

Backtracking builds a solution one choice at a time. At each step it makes a choice, recurses to explore everything that
follows from it, and then undoes the choice before trying the next one. One mutable list is shared by all calls, so the
undo step is what keeps it correct.

```java
static void subsets(List<String> items, int start, List<String> current, List<List<String>> out) {
    out.add(new ArrayList<>(current));          // record a copy of the current choice
    for (int i = start; i < items.size(); i++) {
        current.add(items.get(i));              // choose
        subsets(items, i + 1, current, out);    // explore
        current.remove(current.size() - 1);     // un-choose
    }
}
```

Starting the loop at `start` means each item is only chosen after the items before it, so every subset appears once
(line 4). There are 2^n subsets of n items and copying each costs up to n, so the time is O(n × 2^n); the stack is at
most n deep.

**Permutations** use every item once, in every order. A `boolean[] used` marks the items already in `current`, and
the loop starts from 0 each time. There are n! orders, so the time is O(n × n!) (line 5). Both counts grow so fast that
these methods are only practical for small n: 20 items already have 1,048,576 subsets.

## Pruning: stop early

**Pruning** means not exploring a choice that cannot lead to a solution. Line 7 finds study plans, sets of lessons
whose minutes add up to exactly 60, by building all 2^11 subsets of 11 lessons and checking the total at the end:
4,095 calls (2^12 - 1). Line 8 sorts the minutes and backtracks with two prunes: it stops when the minutes left reach 0,
and it breaks out of the loop as soon as a lesson is longer than the minutes left, because every later lesson is longer
still. It finds the same 14 plans in 69 calls.

## Common mistakes

- No base case, or a call that does not get smaller: the method recurses until `StackOverflowError`.
- Adding the shared list itself to the results instead of a copy. Every entry is the same object, and after the last
  un-choose it is empty (line 6).
- Forgetting to undo a choice, so later branches start from a wrong state.
- Recursing on `substring` or `subList` copies when indexes would do: each copy costs O(n).
- Catching `StackOverflowError` as normal control flow. The worked example does it only to measure the depth.
- Recursion whose depth grows with the input on data you do not control, such as a long linked list.

## Worked example

`Recursion.java` adds up a course outline, measures how deep recursion goes on two threads, counts Fibonacci calls,
generates subsets and permutations of three lessons, shows the shared-list bug, and compares checking every subset with
pruned backtracking. Run it with `java Recursion.java`.

```java
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;

public class Recursion {
    // A course outline is a tree: each section has its own minutes and child sections.
    record Section(String title, int minutes, List<Section> children) {
        Section(String title, int minutes) { this(title, minutes, List.of()); }
    }

    static int totalMinutes(Section s) {
        int total = s.minutes();                      // this section's own work
        for (Section child : s.children())            // base case: no children, so no recursive call
            total += totalMinutes(child);
        return total;
    }

    static int depth;
    static void goDeeper() { depth++; goDeeper(); }   // no base case

    static int deepest() {
        depth = 0;
        try { goDeeper(); } catch (StackOverflowError e) { /* the stack is full */ }
        return depth;
    }

    static long calls;
    static int fib(int n) { calls++; return n < 2 ? n : fib(n - 1) + fib(n - 2); }

    // Subsets: at each start index, record the current choice, then try adding each later item.
    static void subsets(List<String> items, int start, List<String> current, List<List<String>> out) {
        out.add(new ArrayList<>(current));            // a copy: current keeps changing
        for (int i = start; i < items.size(); i++) {
            current.add(items.get(i));                // choose
            subsets(items, i + 1, current, out);      // explore
            current.remove(current.size() - 1);       // un-choose
        }
    }

    static void permutations(List<String> items, boolean[] used, List<String> current, List<List<String>> out) {
        if (current.size() == items.size()) { out.add(new ArrayList<>(current)); return; }
        for (int i = 0; i < items.size(); i++) {
            if (used[i]) continue;
            used[i] = true; current.add(items.get(i));
            permutations(items, used, current, out);
            used[i] = false; current.remove(current.size() - 1);
        }
    }

    static void subsetsShared(List<String> items, int start, List<String> current, List<List<String>> out) {
        out.add(current);                             // bug: the same list object every time
        for (int i = start; i < items.size(); i++) {
            current.add(items.get(i));
            subsetsShared(items, i + 1, current, out);
            current.remove(current.size() - 1);
        }
    }

    // Study plans: sets of lessons whose minutes add up to exactly the target.
    static long planCalls;
    // Brute force: build every subset, and check its total only at the end.
    static int everySubset(int[] minutes, int i, int total, int target) {
        planCalls++;
        if (i == minutes.length) return total == target ? 1 : 0;
        return everySubset(minutes, i + 1, total + minutes[i], target)     // take lesson i
             + everySubset(minutes, i + 1, total, target);                 // skip lesson i
    }

    // Backtracking: stop as soon as a choice cannot lead to a plan.
    static void plans(int[] minutes, int start, int left, List<Integer> current, List<List<Integer>> out) {
        planCalls++;
        if (left == 0) { out.add(new ArrayList<>(current)); return; }
        for (int i = start; i < minutes.length; i++) {
            if (minutes[i] > left) break;             // sorted: every later lesson is longer too
            current.add(minutes[i]);
            plans(minutes, i + 1, left - minutes[i], current, out);
            current.remove(current.size() - 1);
        }
    }

    public static void main(String[] args) throws InterruptedException {
        Section course = new Section("Java DSA", 5, List.of(
                new Section("Linear structures", 10, List.of(new Section("Arrays", 40), new Section("Linked lists", 35))),
                new Section("Trees", 10, List.of(new Section("BST", 45),
                        new Section("Heaps", 30, List.of(new Section("Top-k", 15)))))));
        System.out.println("1 total minutes in the outline: " + totalMinutes(course));

        int mainDepth = deepest();
        int[] bigDepth = new int[1];
        Thread big = new Thread(null, () -> bigDepth[0] = deepest(), "big-stack", 64L * 1024 * 1024);
        big.start(); big.join();
        System.out.println("2 deepest call before StackOverflowError: main thread "
                + String.format(Locale.ROOT, "%,d", mainDepth) + ", thread asking for a 64 MB stack "
                + String.format(Locale.ROOT, "%,d", bigDepth[0]));

        calls = 0;
        int f = fib(30);
        System.out.println("3 fib(30) = " + f + " took " + String.format(Locale.ROOT, "%,d", calls) + " calls");

        List<String> lessons = List.of("arrays", "heaps", "graphs");
        List<List<String>> subs = new ArrayList<>();
        subsets(lessons, 0, new ArrayList<>(), subs);
        System.out.println("4 " + subs.size() + " subsets: " + subs);

        List<List<String>> perms = new ArrayList<>();
        permutations(lessons, new boolean[lessons.size()], new ArrayList<>(), perms);
        System.out.println("5 " + perms.size() + " orders: " + perms);

        List<List<String>> shared = new ArrayList<>();
        subsetsShared(lessons, 0, new ArrayList<>(), shared);
        System.out.println("6 without copying: " + shared);

        int[] minutes = {25, 40, 15, 30, 20, 35, 10, 45, 50, 5, 55};
        Arrays.sort(minutes);
        planCalls = 0;
        int count = everySubset(minutes, 0, 0, 60);
        System.out.println("7 every subset:  " + count + " plans of exactly 60 minutes, "
                + String.format(Locale.ROOT, "%,d", planCalls) + " calls");
        List<List<Integer>> found = new ArrayList<>();
        planCalls = 0;
        plans(minutes, 0, 60, new ArrayList<>(), found);
        System.out.println("8 backtracking:  " + found.size() + " plans of exactly 60 minutes, "
                + String.format(Locale.ROOT, "%,d", planCalls) + " calls; first three " + found.subList(0, 3));
    }
}
```

Output on JDK 25 (JDK 21 gives the same, apart from the depths on line 2):

```text
1 total minutes in the outline: 190
2 deepest call before StackOverflowError: <varies; main thread 15,785, thread asking for a 64 MB stack 4,190,994 on JDK 25 on Windows when this was written>
3 fib(30) = 832040 took 2,692,537 calls
4 8 subsets: [[], [arrays], [arrays, heaps], [arrays, heaps, graphs], [arrays, graphs], [heaps], [heaps, graphs], [graphs]]
5 6 orders: [[arrays, heaps, graphs], [arrays, graphs, heaps], [heaps, arrays, graphs], [heaps, graphs, arrays], [graphs, arrays, heaps], [graphs, heaps, arrays]]
6 without copying: [[], [], [], [], [], [], [], []]
7 every subset:  14 plans of exactly 60 minutes, 4,095 calls
8 backtracking:  14 plans of exactly 60 minutes, 69 calls; first three [[5, 10, 15, 30], [5, 10, 20, 25], [5, 10, 45]]
```

Line 1 is 5 + 10 + 40 + 35 + 10 + 45 + 30 + 15 = 190. Line 3 matches 2 × fib(31) - 1. Line 7 is 2^12 - 1 calls: one
for every node of a full binary tree of take-or-skip choices over 11 lessons. Line 8 prints the first plans in the order
the sorted search finds them.

## Practice and self-review

1. Add a `maxDepth(Section)` method that returns the height of the outline (3 for the worked example's outline).
2. Change `permutations` so that the list `[a, a, b]` gives 3 orders, not 6. Hint: sort, and skip an item equal to the
   previous one when the previous one is not in use.
3. Count the loop steps, not only the calls, in `plans` with `continue` instead of `break`, and explain the difference.
4. The Practice room exercise for this lesson asks you to generate every balanced string of n pairs of brackets, with
   pruning.

Self-review: what is the stack depth of `subsets` for n items, and how many results does it produce?

## References

- [JVM Specification, Java SE 25, 2.5.2: Java Virtual Machine stacks](https://docs.oracle.com/javase/specs/jvms/se25/html/jvms-2.html#jvms-2.5.2)
- [JVM Specification, Java SE 25, 2.6: Frames](https://docs.oracle.com/javase/specs/jvms/se25/html/jvms-2.html#jvms-2.6)
- [StackOverflowError (JDK 25 API)](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/lang/StackOverflowError.html)
- [Thread (JDK 25 API): the constructor with stackSize](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/lang/Thread.html#%3Cinit%3E(java.lang.ThreadGroup,java.lang.Runnable,java.lang.String,long))
- [The java command (JDK 25): -Xss](https://docs.oracle.com/en/java/javase/25/docs/specs/man/java.html)
- [ArrayList (JDK 25 API)](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/ArrayList.html)
