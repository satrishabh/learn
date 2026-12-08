**Baseline:** Java 25; everything here also works on Java 21. The JDK facts are from the JDK 25 API documentation and
the OpenJDK 25 source. **Prerequisite:** the previous lesson, the collections cheat sheet.

## What you will learn

- How to read the time cost of a solution from the shape of its loops, in under a minute.
- How to turn the input limits in a problem statement into the complexity you are aiming for.
- What counts as space, including the call stack.
- What "amortised constant time" means, and why `ArrayList.add` earns it.
- Why deep recursion fails in Java, and what to do instead.

## Why one minute

Interviewers expect two cost statements: one for your brute force before you code, and one for your final solution
after you have tested it. Both should be short: "O(n log n) time for the sort, O(n) extra space for the copy." This
lesson gives you the habits that make that sentence quick and right.

```mermaid
flowchart TD
    accTitle: The one-minute complexity routine
    accDescr: Five steps. Read the input limits and pick a target complexity. Find the loops, including hidden ones inside library calls. Combine them: loops in sequence add, loops inside loops multiply. Count the extra memory, including the recursion stack. Say the result out loud, naming worst case, expected or amortised.
    A["Read the limits: what is n? Pick a target"] --> B["Find every loop, including hidden ones in library calls"]
    B --> C["Combine: in sequence add, nested multiply"]
    C --> D["Count extra memory, including the call stack"]
    D --> E["Say it: time, space, and which case (worst, expected, amortised)"]
```

## Read the time cost from the loop shape

Count how many times the innermost line runs as the input grows, then keep only the fastest-growing term and drop
constant factors.

| Loop shape | How many steps | Big-O |
|---|---|---|
| One pass: `for (i = 0; i < n; i++)` | n | O(n) |
| Every pair: `for i`, then `for (j = i + 1; j < n; j++)` | n(n-1)/2 | O(n²) |
| Halve the range each time (binary search) | about log₂ n | O(log n) |
| `for i` over n, inner `for (j = 1; j < n; j *= 2)` | about n · log₂ n | O(n log n) |
| Sort, then one pass | n log n + n | O(n log n) |
| Try every subset (each item in or out) | 2ⁿ | O(2ⁿ) |
| Try every order of n items | n! | O(n!) |

Three rules cover most cases:

- **In sequence, add; nested, multiply.** A sort followed by a scan is O(n log n + n), which is O(n log n). A loop
  inside a loop is the product.
- **Two inputs keep two letters.** Comparing every lesson (n) against every learner (m) is O(n · m), not O(n²).
- **Look for hidden loops.** `list.contains(x)` on a list scans it. `String` objects cannot change once created,
  so `report += slug` in a loop copies the whole report each time, which is O(n²) characters in total; use a
  `StringBuilder`. `Arrays.sort` on n items costs O(n log n) by itself.

On `Arrays.sort` for primitive arrays: some older guides list its worst case as O(n²), because it is a quicksort.
The JDK 25 documentation says its Dual-Pivot Quicksort "offers O(n log(n)) performance on all data sets", so
O(n log n) is the right answer for Java 25.

## From input limits to a target

The limits in the problem statement tell you how fast the solution has to be. A common rule of thumb, from the USACO
Guide, is to budget about 10⁸ simple operations per second, a conservative figure. Its table of safe limits gives
roughly this:

| If n is at most | Aim for |
|---|---|
| 10 | O(n!) |
| 20 | O(2ⁿ · n) |
| 400 | O(n³) |
| 7,500 | O(n²) |
| 500,000 | O(n log n) |
| 5,000,000 | O(n) |
| larger | O(log n) or O(1) |

So "n up to 10⁵" is telling you that O(n²), about 10¹⁰ steps, is too slow, and the interviewer wants O(n log n) or
O(n). Treat the table as a guide, not a law. Java adds costs that the steps do not show, such as boxing an `int` into
an `Integer` in collections, and a cold JVM runs slower before the JIT compiles the hot code. If you are close to a
limit, prefer the faster approach.

## Space: count what you add

Space complexity is the extra memory your solution uses beyond the input. Say what you are counting.

- A `HashSet` or `HashMap` of up to n entries: O(n).
- A copy of the input, or a `StringBuilder` holding a report of n parts: O(n).
- A few variables: O(1).
- **The call stack.** Each recursive call that has not returned yet holds a stack frame. Recursion that goes n
  calls deep uses O(n) space even if it allocates nothing else. A balanced divide-and-conquer that goes log n deep
  uses O(log n).
- Whether the output counts is a convention. Say "O(1) extra space, not counting the output" when that is what you
  mean.

## Amortised cost: why ArrayList.add is "constant"

The `ArrayList` documentation says `add` runs "in amortized constant time, that is, adding n elements requires O(n)
time." Most adds just write into a free slot. Now and then the backing array is full, and `ArrayList` allocates a
bigger one and copies everything across. That copy costs O(n), but it is rare enough that the total cost of n adds
stays O(n), so each add costs O(1) on average over the sequence. That is what amortised means: an average over a
sequence of operations, not a probability.

How rare? The documentation deliberately does not specify the growth policy. In the OpenJDK 25 source, the first add
allocates 10 slots, and each later growth adds half the current capacity (`oldCapacity >> 1`), so the capacity grows
by 1.5× each time. Any growth by a constant factor gives the same O(n) total: the copies form a geometric series.
The worked example simulates that rule for a million adds: 30 growths and about 2.4 copied elements per add.

Two consequences for interviews:

- Say "amortised O(1)" for `ArrayList.add`, for `ArrayDeque` push and offer (its documentation says amortised
  constant time), and per character for `StringBuilder.append` (its OpenJDK buffer roughly doubles when full). The
  whole loop is then O(n).
- If you know the final size, `new ArrayList<>(n)` skips the growth copies. That trims the constant, not the
  Big-O.

`HashMap` works the same way. When the number of entries exceeds the load factor (0.75 by default) times the
capacity, the table is rebuilt with "approximately twice the number of buckets." Its constant-time `get` and `put`
are *expected* costs that rely on a hash function that spreads keys well. A comment in the OpenJDK 25 source explains
that a crowded bucket is turned into a small tree, giving "worst-case O(log n)" operations when keys are comparable or
have distinct hashes. In an interview, "O(1) expected" is the safe phrase.

## Recursion depth and the stack

The Java Virtual Machine Specification says that if a computation in a thread needs a larger stack than is permitted,
the JVM throws `StackOverflowError`. The `java` launcher's `-Xss` option sets the thread stack size. Its default
depends on the platform: 1024 KB on Linux/x64 and macOS/x64, 2048 KB on Linux/AArch64 and macOS/AArch64, and on
Windows it depends on virtual memory.

How deep is too deep? There is no fixed number. It depends on the stack size and on how big each frame is, and frames
shrink once the JIT compiles the method. On our Windows test machine with JDK 25 defaults, a one-line recursive sum
first overflowed at about 14,000 calls deep, with a slightly different number each run. In the same run, after the
JIT had compiled the method, a 10,000-deep call succeeded. With `-Xss512k` the first overflow came at about 6,000.

The interview rule that follows:

- Recursion that goes **log n** deep (binary search, balanced trees, merge sort) is fine.
- Recursion that can go **n** deep with n in the hundreds of thousands (a linked list, a skewed tree, a long path in
  a graph search) can overflow. Say so, and offer an iterative version or an explicit `ArrayDeque` stack.
- Raising `-Xss` is a workaround you can mention, not a fix the interviewer is looking for.

## Worked example

`CountSteps.java` counts steps instead of timing them, so the output is the same on every machine. It counts each
loop shape, simulates the OpenJDK `ArrayList` growth rule, and shows recursion running out of stack where a loop
does not.

```java
public class CountSteps {
    // 1. One pass over n items: n steps.
    static long linear(int n) {
        long steps = 0;
        for (int i = 0; i < n; i++) steps++;
        return steps;
    }

    // 2. Every pair i < j: n(n-1)/2 steps, which is O(n^2).
    static long allPairs(int n) {
        long steps = 0;
        for (int i = 0; i < n; i++)
            for (int j = i + 1; j < n; j++) steps++;
        return steps;
    }

    // 3. Halve the range each time, as binary search does: about log2(n) steps.
    static long halving(int n) {
        long steps = 0;
        for (int size = n; size > 1; size /= 2) steps++;
        return steps;
    }

    // 4. An outer loop over n with an inner loop that doubles: n * log2(n) steps.
    static long nLogN(int n) {
        long steps = 0;
        for (int i = 0; i < n; i++)
            for (int j = 1; j < n; j *= 2) steps++;
        return steps;
    }

    // 5. ArrayList's growth rule in the JDK 25 source: the first add allocates 10 slots; when full, the new
    //    capacity is old + (old >> 1). Count how many elements get copied over n adds.
    static String arrayListCopies(int n) {
        long capacity = 0, copies = 0, grows = 0;
        for (int size = 0; size < n; size++) {
            if (size == capacity) {
                copies += size;
                capacity = capacity == 0 ? 10 : capacity + (capacity >> 1);
                grows++;
            }
        }
        return grows + " grows, " + copies + " copies, " + String.format("%.2f", (double) copies / n) + " per add";
    }

    // 6. Recursion uses one stack frame per call; a deep enough recursion runs out of stack.
    static long sumRecursive(int n) { return n == 0 ? 0 : n + sumRecursive(n - 1); }
    static long sumIterative(int n) { long s = 0; for (int i = 1; i <= n; i++) s += i; return s; }

    public static void main(String[] args) {
        for (int n : new int[] {1_000, 1_000_000}) {
            System.out.printf("n=%,d: linear %,d | pairs %,d | halving %d | n log n %,d%n",
                    n, linear(n), n <= 100_000 ? allPairs(n) : (long) n * (n - 1) / 2, halving(n), nLogN(n));
        }
        System.out.println("ArrayList, 1,000,000 adds: " + arrayListCopies(1_000_000));
        System.out.println("iterative sum to 1,000,000: " + sumIterative(1_000_000));
        try {
            sumRecursive(1_000_000);
            System.out.println("recursive sum to 1,000,000: finished");
        } catch (StackOverflowError e) {
            System.out.println("recursive sum to 1,000,000: StackOverflowError");
        }
    }
}
```

Output on JDK 25 (the same on JDK 21):

```text
n=1,000: linear 1,000 | pairs 499,500 | halving 9 | n log n 10,000
n=1,000,000: linear 1,000,000 | pairs 499,999,500,000 | halving 19 | n log n 20,000,000
ArrayList, 1,000,000 adds: 30 grows, 2430972 copies, 2.43 per add
iterative sum to 1,000,000: 500000500000
recursive sum to 1,000,000: StackOverflowError
```

What to notice:

- Going from n = 1,000 to n = 1,000,000 multiplies the linear count by 1,000, the n log n count by 2,000, and the
  pair count by about a million. That is why O(n²) is fine for a thousand items and hopeless for a million. The
  program computes the million-item pair count with the formula n(n-1)/2, because counting half a trillion steps
  one by one would take minutes.
- Halving a million takes only 19 steps. Logarithms grow very slowly.
- A million adds copy about 2.4 million elements in total: a constant number per add, which is amortised O(1).
- The loop sums to a million in O(1) extra space. The recursion needs a million stack frames and runs out.

**Complexity of the program's parts:** `linear` O(n), `allPairs` O(n²), `halving` O(log n), `nLogN` O(n log n),
all with O(1) extra space. `sumRecursive` is O(n) time and O(n) stack space, and `sumIterative` is O(n) time and
O(1) space.

## Saying it in an interview

A model answer for "sort the scores, then find the first gap bigger than k":

> "Sorting is O(n log n), the scan is O(n), so O(n log n) overall. Extra space is O(1) beyond the array, because I
> sort in place. If I had to keep the input unchanged, the copy would make it O(n)."

And for a hash-based answer: "O(n) expected time, because each `HashSet` operation is constant time on average;
O(n) extra space for the set."

## Common mistakes

- Calling a solution O(n) when it calls `list.contains`, `indexOf` or `String +=` inside the loop.
- Forgetting the sort: "I sort and then scan, so O(n)" is wrong; the sort dominates.
- Saying a recursive solution uses O(1) space. The stack counts.
- Saying `HashMap` lookups are O(1) without "expected" or "on average".
- Confusing amortised (an average over a sequence, guaranteed) with expected (an average over random inputs or
  hashing).
- Writing O(n²) for two different inputs when it is O(n · m).

## Practice and self-review

1. What is the cost of a loop over n learners that, for each learner, calls `Collections.sort` on that learner's
   list of k lessons? (O(n · k log k).)
2. A problem says n ≤ 2 · 10⁵. Your idea checks every pair. Is that fast enough? What target do you aim for?
3. Rewrite `sumRecursive` so that it cannot overflow the stack, and state its space before and after.
4. The Practice room exercise for this lesson gives you a slow duplicate check and asks you to state its cost, fix
   it and state the new cost.

Self-review: can you look at any loop in this lesson and say its time and space in one sentence, including which
case (worst, expected or amortised) you mean?

## References

- [ArrayList (JDK 25 API): amortised constant-time add](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/ArrayList.html)
- [HashMap (JDK 25 API): load factor and rehashing](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/HashMap.html)
- [Arrays (JDK 25 API): sort performance](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/Arrays.html)
- [String (JDK 25 API): strings are constant](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/lang/String.html)
- [The java command (JDK 25): -Xss and its defaults](https://docs.oracle.com/en/java/javase/25/docs/specs/man/java.html)
- [JVM Specification, Java SE 25, section 2.5.2: Java Virtual Machine Stacks](https://docs.oracle.com/javase/specs/jvms/se25/html/jvms-2.html#jvms-2.5.2)
- [OpenJDK source: ArrayList.grow and HashMap tree bins](https://github.com/openjdk/jdk/tree/master/src/java.base/share/classes/java/util)
- [USACO Guide: Time Complexity (operation budget and input-size table)](https://usaco.guide/bronze/time-comp)
