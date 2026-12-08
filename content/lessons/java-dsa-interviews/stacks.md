**Baseline:** Java 25; everything here also works on Java 21. **Prerequisites:** "Sliding window: fixed and variable
windows" in this topic, and the Java collections cheat sheet.

## What you will learn

- When a stack is the right tool: the newest item matters first (matching, undo, nesting, evaluation).
- Why interview code should use `Deque` and `ArrayDeque` instead of `java.util.Stack`, and what `push`, `pop` and
  `peek` do on an empty deque.
- Four problems, each with its brute force, the improvement and both costs:
  - balanced brackets
  - a stack that also returns its minimum in O(1)
  - evaluating a postfix expression
  - a first-in, first-out queue built from two stacks
- The Java traps: comparing `Integer` values from two stacks with `==`, operand order, integer division, overflow
  and `null`.

**How the problems were chosen.** We checked these public lists: the Tech Interview Handbook's stack, queue and
practice-plan pages, GeeksforGeeks' stack interview list and its monotonic-stack page, the NeetCode problem list,
and the USACO Guide's stack and sliding-window modules.

- Balanced brackets appeared on four of these pages.
- The minimum stack, postfix evaluation and the queue from two stacks appeared on three each.

Monotonic stacks (the next warmer day, stock spans, the largest rectangle) are the next lesson. Queues and deques,
including the sliding-window maximum, follow it. The problems below are written for this site.

## The Java stack: `Deque`, not `Stack`

`java.util.Stack` extends `Vector`, whose methods are synchronized. Its javadoc says that `Deque` and its
implementations provide a more complete and consistent set of stack operations and "should be used in preference to
this class". `ArrayDeque`'s javadoc adds that it is likely to be faster than `Stack` when used as a stack.

```java
Deque<Integer> stack = new ArrayDeque<>();
stack.push(5);        // addFirst
stack.peek();         // peekFirst: null if empty
stack.pop();          // removeFirst: NoSuchElementException if empty
```

Things that differ from `Stack`, all shown in lines 5 and 6 of the worked example:

- `ArrayDeque` rejects `null`: `push(null)` throws `NullPointerException`.
- Printing or iterating an `ArrayDeque` used as a stack goes from top to bottom. A `Stack` prints bottom to top,
  because it is a `Vector`.
- Most `ArrayDeque` operations run in amortized constant time, and it is not thread-safe.

Say this in the interview in one sentence: "I'll use `ArrayDeque` as the stack; `Stack` is a legacy synchronized
class." It shows you know the library.

## Problem 1: balanced brackets

**Problem.** A lesson's code snippet must have balanced `()`, `[]` and `{}`: each closer matches the most recent
unclosed opener of the same kind. Other characters don't matter.

**Brute force:** delete adjacent pairs like `()` until nothing changes. If the result is empty, the text was
balanced. Each pass is O(n) and there can be O(n) passes: O(n²).

**Stack.** Push each opener. On a closer, the stack must be non-empty and its top must be the matching opener. At
the end, the stack must be empty. O(n) time and O(n) space.

Two edge cases interviewers check: a closer with an empty stack (`"}{"`), and openers left over at the end (`"(("`).

## Problem 2: a stack with its minimum in O(1)

**Problem.** Keep a stack of quiz scores that supports `push`, `pop`, `top` and `min` (the lowest score in the stack),
all in O(1).

**Brute force:** scan the stack on every `min`: O(n) per call.

**Two stacks.** Next to the values, keep a second stack holding the minimum **at each depth**. Pushing `x` pushes
`min(x, current minimum)`. Popping pops both, which brings back the previous minimum. Every operation is O(1), with
O(n) extra space. A common follow-up asks for less space: push to the minimum stack only when `x <= min`, and pop it
only when the popped value equals the minimum. The `<=` keeps duplicates of the minimum right.

**Java trap.** With `Deque<Integer>`, `values.peek() == mins.peek()` compares two `Integer` **references**. Java
only guarantees the same object for boxed values from -128 to 127 (JLS 5.1.7). Line 5 of the worked example shows
`==` returning `false` for 1000 on JDK 25 and `true` for 100. A solution that passes on small scores and fails on
large ones is a classic interview bug. Compare with `equals`, or unbox to `int` first.

## Problem 3: evaluate a postfix expression

**Problem.** Evaluate a postfix (reverse Polish) expression like `3 4 + 2 *`, where each operator applies to the two
values before it. Tokens are separated by spaces and numbers can be negative.

**Brute force:** repeatedly find the first operator, replace it and its two operands with the result, and rebuild
the list: O(n²).

**Stack.** Push numbers. For an operator, pop the **right** operand first, then the left, and push the result. At
the end exactly one value must remain. O(n) time and O(n) space.

**Java traps.**

- **Operand order.** `8 3 -` is 8 - 3, not 3 - 8. The first value popped is the right operand.
- **Division truncates toward zero** (JLS 15.17.2). `7 -2 /` is -3, not -4. Say this if the interviewer expects
  floor division.
- **Overflow.** `2000000000 2 *` overflows an `int` silently. The worked example uses `long`. Mention
  `Math.multiplyExact` if overflow must be detected.
- **Negative numbers.** Don't decide "is this an operator?" by the first character, because `-3` starts with `-`.
  Compare the whole token.

## Problem 4: a queue from two stacks

**Problem.** Build a first-in, first-out queue from two stacks.

**Naive version:** keep everything in one stack. To take the oldest item, move everything to the other stack and
back: O(n) per `poll`.

**Two stacks with lazy transfer.** `offer` pushes onto `in`. `poll` pops from `out`. Only when `out` is empty, move
everything from `in` to `out`, which reverses the order so the oldest item is on top.

```mermaid
flowchart LR
    accTitle: A queue built from two stacks
    accDescr: offer pushes onto the in stack. poll pops from the out stack. When the out stack is empty, every element is moved from in to out, which reverses their order so the oldest element is on top of out.
    O["offer(x)"] --> IN["in stack (newest on top)"]
    IN -->|"only when out is empty: move all, order reverses"| OUT["out stack (oldest on top)"]
    OUT --> P["poll() / peek()"]
```

A single `poll` can cost O(n), but each element is pushed and popped at most twice in its whole life. So any
sequence of m operations costs O(m): **amortized** O(1) per operation. Interviewers ask you to explain amortized
cost here. The answer is "each element moves from `in` to `out` once".

## Worked example

`Stacks.java` solves the four problems and shows the traps. It also checks the bracket checker against the brute
force, the minimum stack against a list scan, and the two-stack queue against `ArrayDeque`, on 2,000 random inputs
each.

```java
import java.util.*;

public class Stacks {
    // 1. Balanced brackets. Push each opener; a closer must match the opener on top. O(n) time, O(n) space.
    static boolean balanced(String code) {
        Deque<Character> open = new ArrayDeque<>();
        for (char c : code.toCharArray()) {
            switch (c) {
                case '(', '[', '{' -> open.push(c);
                case ')', ']', '}' -> {
                    char want = c == ')' ? '(' : c == ']' ? '[' : '{';
                    if (open.isEmpty() || open.pop() != want) return false;
                }
                default -> { }                              // other characters do not matter
            }
        }
        return open.isEmpty();                              // an opener left over is unbalanced too
    }

    // Brute force: delete adjacent pairs until nothing changes. O(n^2) time.
    static boolean balancedBrute(String code) {
        String s = code.replaceAll("[^()\\[\\]{}]", ""), before;
        do {
            before = s;
            s = s.replace("()", "").replace("[]", "").replace("{}", "");
        } while (!s.equals(before));
        return s.isEmpty();
    }

    // 2. A stack of scores that also answers "lowest score so far" in O(1).
    //    mins holds the minimum at each depth, so pop restores the previous minimum. O(n) extra space.
    static final class MinStack {
        private final Deque<Integer> values = new ArrayDeque<>();
        private final Deque<Integer> mins = new ArrayDeque<>();
        void push(int x) { values.push(x); mins.push(mins.isEmpty() ? x : Math.min(x, mins.peek())); }
        int pop() { mins.pop(); return values.pop(); }
        int top() { return values.peek(); }
        int min() { return mins.peek(); }
    }

    // 3. Evaluate a postfix expression such as "3 4 + 2 *". Operands are pushed; an operator pops the right
    //    operand first, then the left. long avoids int overflow; / truncates toward zero. O(n) time and space.
    static long evalPostfix(String expression) {
        Deque<Long> stack = new ArrayDeque<>();
        for (String token : expression.trim().split("\\s+")) {
            switch (token) {
                case "+", "-", "*", "/" -> {
                    long right = stack.pop(), left = stack.pop();
                    stack.push(switch (token) {
                        case "+" -> left + right;
                        case "-" -> left - right;
                        case "*" -> left * right;
                        default -> left / right;
                    });
                }
                default -> stack.push(Long.parseLong(token));   // handles negative numbers such as -3
            }
        }
        if (stack.size() != 1) throw new IllegalArgumentException("malformed: " + expression);
        return stack.pop();
    }

    // 4. A FIFO queue from two stacks. offer pushes onto in; poll pops from out, refilling out from in only
    //    when out is empty. Each element moves at most once, so every operation is amortized O(1).
    static final class TwoStackQueue<T> {
        private final Deque<T> in = new ArrayDeque<>(), out = new ArrayDeque<>();
        void offer(T x) { in.push(x); }
        T poll() { refill(); return out.isEmpty() ? null : out.pop(); }
        T peek() { refill(); return out.peek(); }
        int size() { return in.size() + out.size(); }
        private void refill() { if (out.isEmpty()) while (!in.isEmpty()) out.push(in.pop()); }
    }

    public static void main(String[] args) {
        String[] snippets = { "if (a[i] > max) { max = a[i]; }", "list.get(0]", "{[()()]}", "((", "", "}{" };
        StringBuilder line = new StringBuilder("1 balanced:");
        for (String s : snippets) line.append(" \"").append(s).append("\" ").append(balanced(s)).append(';');
        System.out.println(line);

        MinStack scores = new MinStack();
        StringBuilder trace = new StringBuilder("2 push/pop with min:");
        for (int x : new int[] {70, 55, 90, 55, 40}) { scores.push(x); trace.append(" push ").append(x).append(" min ").append(scores.min()).append(';'); }
        for (int i = 0; i < 3; i++) { int x = scores.pop(); trace.append(" pop ").append(x).append(" min ").append(scores.min()).append(';'); }
        System.out.println(trace);

        System.out.println("3 postfix: \"3 4 + 2 *\" = " + evalPostfix("3 4 + 2 *") + ", \"8 3 -\" = " + evalPostfix("8 3 -")
                + ", \"7 -2 /\" = " + evalPostfix("7 -2 /") + ", \"2000000000 2 *\" = " + evalPostfix("2000000000 2 *"));

        TwoStackQueue<String> q = new TwoStackQueue<>();
        q.offer("lesson-1"); q.offer("lesson-2");
        String first = q.poll();
        q.offer("lesson-3");
        System.out.println("4 queue: poll " + first + ", poll " + q.poll() + ", poll " + q.poll() + ", poll on empty " + q.poll());

        // Java traps.
        Deque<Integer> a = new ArrayDeque<>(List.of(1000)), b = new ArrayDeque<>(List.of(1000));
        Deque<Integer> c = new ArrayDeque<>(List.of(100)), d = new ArrayDeque<>(List.of(100));
        System.out.println("5 peek() == peek() for 1000: " + (a.peek() == b.peek()) + ", for 100: " + (c.peek() == d.peek())
                + ", equals for 1000: " + a.peek().equals(b.peek()));
        Stack<String> legacy = new Stack<>();
        Deque<String> modern = new ArrayDeque<>();
        for (String s : List.of("bottom", "middle", "top")) { legacy.push(s); modern.push(s); }
        System.out.println("6 iteration order: Stack " + legacy + ", ArrayDeque " + modern);
        String emptyPop;
        try { new ArrayDeque<Integer>().pop(); emptyPop = "no exception"; } catch (NoSuchElementException e) { emptyPop = "NoSuchElementException"; }
        String nullPush;
        try { new ArrayDeque<Integer>().push(null); nullPush = "accepted"; } catch (NullPointerException e) { nullPush = "NullPointerException"; }
        System.out.println("  empty pop(): " + emptyPop + ", empty peek(): " + new ArrayDeque<Integer>().peek() + ", push(null): " + nullPush);

        // Random checks against brute force or the JDK.
        Random r = new Random(7);
        boolean ok1 = true, ok2 = true, ok4 = true;
        for (int t = 0; t < 2_000; t++) {
            StringBuilder s = new StringBuilder();
            for (int i = r.nextInt(12); i > 0; i--) s.append("()[]{}x".charAt(r.nextInt(7)));
            ok1 &= balanced(s.toString()) == balancedBrute(s.toString());

            MinStack m = new MinStack();
            List<Integer> mirror = new ArrayList<>();
            ArrayDeque<Integer> jdk = new ArrayDeque<>();
            TwoStackQueue<Integer> mine = new TwoStackQueue<>();
            for (int op = 0; op < 30; op++) {
                if (mirror.isEmpty() || r.nextInt(3) > 0) { int x = r.nextInt(2_000) - 1_000; m.push(x); mirror.add(x); }
                else { ok2 &= m.pop() == mirror.remove(mirror.size() - 1); }
                if (!mirror.isEmpty()) ok2 &= m.min() == Collections.min(mirror);
                if (r.nextBoolean()) { jdk.offer(op); mine.offer(op); } else ok4 &= Objects.equals(jdk.poll(), mine.poll());
            }
        }
        System.out.println("7 2,000 random cases: brackets match brute force " + ok1 + ", min stack matches a list scan " + ok2
                + ", two-stack queue matches ArrayDeque " + ok4);
    }
}
```

Output on JDK 25 (the same on JDK 21):

```text
1 balanced: "if (a[i] > max) { max = a[i]; }" true; "list.get(0]" false; "{[()()]}" true; "((" false; "" true; "}{" false;
2 push/pop with min: push 70 min 70; push 55 min 55; push 90 min 55; push 55 min 55; push 40 min 40; pop 40 min 55; pop 55 min 55; pop 90 min 55;
3 postfix: "3 4 + 2 *" = 14, "8 3 -" = 5, "7 -2 /" = -3, "2000000000 2 *" = 4000000000
4 queue: poll lesson-1, poll lesson-2, poll lesson-3, poll on empty null
5 peek() == peek() for 1000: false, for 100: true, equals for 1000: true
6 iteration order: Stack [bottom, middle, top], ArrayDeque [top, middle, bottom]
  empty pop(): NoSuchElementException, empty peek(): null, push(null): NullPointerException
7 2,000 random cases: brackets match brute force true, min stack matches a list scan true, two-stack queue matches ArrayDeque true
```

What to notice:

- **Line 1:** `"list.get(0]"` fails because `]` meets `(`, and `"(("` fails because openers are left over.
- **Line 2:** pushing a second 55 keeps the minimum at 55. After popping 40 and that 55, the minimum is still 55
  from the first one.
- **Line 3:** `7 -2 /` is -3 because division truncates toward zero, and the product needs a `long`.
- **Line 5:** `==` on two `Integer` values of 1000 is `false` on JDK 25. Only -128 to 127 are guaranteed to share an
  object.

## Common mistakes

- Using `java.util.Stack`, or `LinkedList` as a stack, without saying why.
- Calling `pop()` on an empty deque. Check `isEmpty()`, or use `poll()`/`peek()`, which return `null`.
- Forgetting to check that the stack is empty at the end of the bracket check.
- Comparing `Integer` values from two collections with `==`.
- Popping the operands of `-` and `/` in the wrong order.
- Moving elements from `in` to `out` on every `poll`, even when `out` is not empty. That breaks FIFO order.

## Complexity summary

| Problem | Brute force | With a stack | Extra space |
|---|---|---|---|
| Balanced brackets | O(n²) | O(n) | O(n) |
| Minimum stack | O(n) per `min` | O(1) per operation | O(n) |
| Postfix evaluation | O(n²) | O(n) | O(n) |
| Queue from two stacks | O(n) per `poll` | amortized O(1) per operation | O(n) |

## Practice and self-review

1. Change `balanced` to return the index of the first unmatched bracket, or -1.
2. Make `MinStack` use less space by pushing to `mins` only when needed. Test it with repeated minimums.
3. Add a `%` operator to `evalPostfix`. What does `-7 3 %` give in Java, and why?
4. The Practice room exercise for this lesson asks you to build undo and redo for a lesson editor with two stacks.

Self-review: can you explain amortized O(1) for the two-stack queue in two sentences?

## References

- [Deque (JDK 25 API): push, pop and peek are the Stack equivalents](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/Deque.html)
- [ArrayDeque (JDK 25 API): faster than Stack, null elements prohibited, amortized constant time](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/ArrayDeque.html)
- [Stack (JDK 25 API): prefer Deque](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/Stack.html)
- [Vector (JDK 25 API): synchronized](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/Vector.html)
- [JLS 25, 5.1.7: Boxing Conversion (values guaranteed to share an object)](https://docs.oracle.com/javase/specs/jls/se25/html/jls-5.html#jls-5.1.7)
- [JLS 25, 15.17.2: Division Operator / (rounds toward zero)](https://docs.oracle.com/javase/specs/jls/se25/html/jls-15.html#jls-15.17.2)
- [Math (JDK 25 API): multiplyExact](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/lang/Math.html)
- Lists used only to choose and rank the problems: [Tech Interview Handbook: stack](https://www.techinterviewhandbook.org/algorithms/stack/),
  [queue](https://www.techinterviewhandbook.org/algorithms/queue/) and
  [practice plan](https://www.techinterviewhandbook.org/best-practice-questions/);
  [GeeksforGeeks: stack interview problems](https://www.geeksforgeeks.org/dsa/top-50-problems-on-stack-data-structure-asked-in-interviews/)
  and [monotonic stack](https://www.geeksforgeeks.org/dsa/introduction-to-monotonic-stack-2/);
  [NeetCode problem list](https://github.com/neetcode-gh/leetcode);
  [USACO Guide: stacks](https://usaco.guide/gold/stacks) and [sliding window](https://usaco.guide/gold/sliding-window)
