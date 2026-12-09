**Baseline:** Java 25; everything here also works on Java 21. **Prerequisites:** "Stacks: brackets, minimum stack,
postfix evaluation and a queue from two stacks" in this topic.

## What you will learn

- Java's `Queue` and `Deque` methods: which ones throw and which return `null` or `false`, and why `ArrayDeque` is
  the default choice.
- Three problems, each with its brute force, the better solution and both costs:
  - the largest value in every window of k values, with a monotonic deque
  - a stack built from a queue
  - a fixed-size circular buffer, which is also how `ArrayDeque` stores its elements
- The Java traps: `Integer` values compared with `==`, `%` on a negative index, and `null` in a queue.

**How the problems were chosen.** For the stack and queue lessons we checked the Tech Interview Handbook's stack,
queue and practice-plan pages, GeeksforGeeks' stack list, its queue interview list and its queue overview page, the
NeetCode problem list and the USACO Guide's stack and sliding-window modules.

- A stack built from queues appeared on four lists in the first round and on all three queue pages we could read in
  a second round (InterviewBit and a Reddit search could not be read).
- The sliding-window maximum, the circular queue and the first non-repeating character of a stream appeared on two
  each. The last one is this lesson's practice exercise.
- A queue built from two stacks also recurs, and it is in the stacks lesson.

The problems below are written for this site.

## Queues and deques in Java

A **queue** is first in, first out: add at the back, remove from the front. A **deque** (double-ended queue) can add
and remove at both ends, so it can act as a queue or as a stack.

The `Queue` interface has two methods for each operation, one that throws when it fails and one that returns a
special value:

| Operation | Throws an exception | Returns a special value |
|---|---|---|
| Insert at the back | `add(e)` | `offer(e)` returns `false` |
| Remove the front | `remove()` | `poll()` returns `null` |
| Look at the front | `element()` | `peek()` returns `null` |

`Deque` adds the same pairs for each end: `offerFirst`, `offerLast`, `pollFirst`, `pollLast`, `peekFirst`,
`peekLast`, and the throwing forms.

**Use `ArrayDeque`.** Its documentation says it is "likely to be faster than Stack when used as a stack, and faster
than LinkedList when used as a queue", and that most operations run in amortized constant time. It is not
thread-safe, and it prohibits `null`: `offer(null)` throws `NullPointerException`. The `Queue` documentation
explains why `null` should not go into any queue, even `LinkedList`, which allows it: `poll` uses `null` to mean
"empty".

For a fixed capacity shared between threads, `java.util.concurrent.ArrayBlockingQueue` is "a bounded blocking queue
backed by an array".

## Problem 1: the largest value in every window

**Problem.** `minutes[i]` is how long a learner studied on day `i`. For every run of `k` consecutive days, report the
most minutes studied on one day in that run. With `n` days there are `n - k + 1` answers.

**Brute force:** scan each window for its maximum. O(n·k) time, O(1) extra space. With n = 200,000 and k = 100,000
that is about 10¹⁰ steps.

**Monotonic deque.** Keep a deque of indices whose values **decrease from front to back**. The front is always the
maximum of the current window. For each new index `i`:

1. If the front index is `i - k`, it has just left the window: remove it from the front.
2. While the value at the back is `<=` the new value, remove it from the back. A smaller, older value can never be a
   window's maximum again, because the new value stays in the window longer.
3. Add `i` at the back.
4. Once `i >= k - 1`, the window is full and its maximum is `v[front]`.

Each index enters the deque once and leaves at most once, so the total work is O(n), whatever k is. The deque holds
at most k indices: O(k) extra space, plus O(n - k + 1) for the answer.

```mermaid
flowchart TD
    accTitle: One step of the sliding window maximum
    accDescr: For each new index i, first remove the front index if it equals i minus k, because it left the window. Then remove indices from the back while their value is at most the new value. Add i at the back. If the window is full, the value at the front index is the window's maximum.
    A["next index i"] --> B{"front index == i - k?"}
    B -->|yes| C["pollFirst: it left the window"]
    B -->|no| D
    C --> D{"v[back] <= v[i]?"}
    D -->|yes| E["pollLast: never a maximum again"]
    E --> D
    D -->|no| F["offerLast(i)"]
    F --> G{"i >= k - 1?"}
    G -->|yes| H["answer = v[front]"]
```

Line 1 of the worked example traces the deque's values for `[4, 2, 12, 3, 8, 6, 1, 7]` and k = 3. At day 5, 12 (day
2) leaves the window from the front. At day 7, 8 leaves from the front, then 1 and 6 are removed from the back by 7.

**Store indices, not values.** Step 1 needs to know when the front left the window, and only an index can tell you.

**Likely follow-up:** "Could you use a heap?" Yes: a max-heap of (value, index) pairs, discarding the top while its
index is outside the window. That is O(n log n). Removing a specific old element instead costs more, because
`PriorityQueue.remove(Object)` is linear time, according to its documentation. The deque is better.

## Problem 2: a stack built from a queue

**Problem.** Build a last-in, first-out stack (`push`, `pop`, `peek`) using only a first-in, first-out queue's
operations: add at the back, remove from the front, look at the front, and size.

**Make push expensive.** After adding `x` at the back, take each of the older elements from the front and add it at
the back again. Then `x` is at the front, where `pop` and `peek` find it.

```mermaid
flowchart LR
    accTitle: Pushing c onto a stack built from a queue
    accDescr: The queue holds b then a, front first. push c adds c at the back, giving b, a, c. Rotating twice moves b and then a behind c, giving c, b, a. Now poll returns c, the last element pushed.
    S0["front: b, a"] -->|"offer(c)"| S1["front: b, a, c"]
    S1 -->|"rotate: poll b, offer b"| S2["front: a, c, b"]
    S2 -->|"rotate: poll a, offer a"| S3["front: c, b, a"]
    S3 -->|"pop = poll()"| R["c"]
```

`push` is O(n) time (n - 1 rotations), `pop` and `peek` are O(1), and the space is O(n) for the elements.

**The alternative:** make `push` O(1) by adding at the back, and make `pop` O(n) by rotating all but the last
element to the front first. Say which one you would pick: rotate on push when reads (pops and peeks) are more common
than writes, and on pop otherwise. Some interviewers ask for two queues; the idea is the same, moving elements into
the second queue instead of back into the first.

**Likely follow-up:** "Would you use this in real code?" No: `ArrayDeque` is already a stack with O(1) push and pop.
The problem tests whether you understand the two orders.

## Problem 3: a circular buffer

**Problem.** Build a queue that holds at most `capacity` elements in a fixed array: `offer` returns `false` when it
is full, and `poll` returns `null` when it is empty. Then add `offerFirst`, so it can act as a deque.

**Shifting the array** after every `poll` costs O(n) per poll. A **circular buffer** never moves elements: it keeps
the index of the oldest element (`head`) and the number of elements (`size`), and lets indices wrap around the end of
the array.

- The back slot is `(head + size) % capacity`.
- `poll` takes the element at `head`, clears that slot, and moves `head` to `(head + 1) % capacity`.
- `offerFirst` moves `head` back one slot, wrapping from 0 to `capacity - 1`.

Every operation is O(1) time, and the space is O(capacity).

**Full or empty?** When the buffer is full, the back has caught up with `head`, which is also where it is when the
buffer is empty. Keeping `size` tells them apart. The other usual fix is to leave one slot unused, so full means
"the back is one behind `head`".

**Java traps.**

- **`%` with a negative index.** Stepping back from slot 0 with `(head - 1) % capacity` gives -1, and the array
  access throws. In Java the remainder "can be negative only if the dividend is negative" (JLS 15.17.3), so `-1 % 5`
  is -1. Use `Math.floorMod(head - 1, capacity)`, whose result has the sign of the divisor, or add `capacity` before
  taking the remainder. Line 4 of the worked example shows an empty buffer of 3: `offerFirst` puts the element in
  slot 2.
- **Clear the slot on `poll`.** Otherwise the array keeps a reference to a removed element.

`ArrayDeque` works the same way. Its JDK 25 source stores elements in "a circular array" with `head` and `tail`
indices, and its `dec` method wraps from -1 to the last slot. Unlike this buffer, it grows when it is full.

**Likely follow-ups:** "Overwrite the oldest element when full" (for example, to keep the last N log lines): when
full, write the new element at `head` and advance `head`. "Make it safe for several threads": use `ArrayBlockingQueue`,
or lock around each operation.

## A trap for every deque of indices: `Integer` and `==`

A `Deque<Integer>` hands back `Integer` objects. Comparing one with an `int` is safe: `dq.peekFirst() == i - k`
unboxes the `Integer` and compares numbers (JLS 15.21.1). Comparing two `Integer` objects with `==` compares
references (JLS 15.21.3). `Integer.valueOf`, which autoboxing uses, "will always cache values in the range -128 to
127", so small values look right in a test and larger ones fail. Line 5 of the worked example shows it: two 100s are
`==`, two 1000s are not (on this JDK; values outside the range may or may not be cached). Use `equals`, or unbox to
`int` first.

## Worked example

`QueuesAndDeques.java` solves the three problems and shows the traps. It checks each solution against a brute force
or `ArrayDeque` on 2,000 random cases, and runs a window maximum over 200,000 values with k = 100,000.

```java
import java.util.ArrayDeque;
import java.util.Arrays;
import java.util.Deque;
import java.util.Objects;
import java.util.Queue;
import java.util.Random;

public class QueuesAndDeques {
    // Problem 1: the largest value in every window of k consecutive values.
    // The deque holds indices; their values decrease from front to back, so the front is the window's maximum.
    static int[] windowMax(int[] v, int k, StringBuilder trace) {
        int[] out = new int[v.length - k + 1];
        Deque<Integer> dq = new ArrayDeque<>();
        for (int i = 0; i < v.length; i++) {
            if (!dq.isEmpty() && dq.peekFirst() == i - k) dq.pollFirst();      // the front just left the window
            while (!dq.isEmpty() && v[dq.peekLast()] <= v[i]) dq.pollLast();   // never a maximum again
            dq.offerLast(i);
            if (i >= k - 1) out[i - k + 1] = v[dq.peekFirst()];
            if (trace != null) {
                trace.append("  i=").append(i).append(" v=").append(v[i]).append(" deque values ");
                trace.append(dq.stream().map(j -> v[j]).toList());
                if (i >= k - 1) trace.append(" max ").append(v[dq.peekFirst()]);
                trace.append('\n');
            }
        }
        return out;
    }

    static int[] windowMaxBrute(int[] v, int k) {
        int[] out = new int[v.length - k + 1];
        for (int s = 0; s + k <= v.length; s++) {
            int max = v[s];
            for (int j = s + 1; j < s + k; j++) max = Math.max(max, v[j]);
            out[s] = max;
        }
        return out;
    }

    // Problem 2: a last-in, first-out stack built from one FIFO queue.
    // push adds x at the back, then moves every older element behind it, so x is at the front.
    static final class QueueStack<T> {
        private final Queue<T> q = new ArrayDeque<>();

        void push(T x) {
            q.offer(x);
            for (int i = 1; i < q.size(); i++) q.offer(q.poll());
        }

        T pop() { return q.poll(); }     // null when empty, like Deque.poll
        T peek() { return q.peek(); }
        boolean isEmpty() { return q.isEmpty(); }
    }

    // Problem 3: a fixed-capacity circular buffer. head is the oldest slot; size says how many slots are in use,
    // which tells "full" from "empty" even though head is the same in both.
    static final class RingBuffer<T> {
        private final Object[] slots;
        private int head, size;

        RingBuffer(int capacity) { slots = new Object[capacity]; }

        boolean offer(T x) {                       // add at the back; false when full
            if (size == slots.length) return false;
            slots[(head + size) % slots.length] = x;
            size++;
            return true;
        }

        boolean offerFirst(T x) {                  // add at the front, as a deque would; false when full
            if (size == slots.length) return false;
            head = Math.floorMod(head - 1, slots.length);
            slots[head] = x;
            size++;
            return true;
        }

        @SuppressWarnings("unchecked")
        T poll() {                                 // remove from the front; null when empty
            if (size == 0) return null;
            T x = (T) slots[head];
            slots[head] = null;                    // don't keep a reference to a removed element
            head = (head + 1) % slots.length;
            size--;
            return x;
        }

        int size() { return size; }
        String slots() { return Arrays.toString(slots) + " head=" + head; }
    }

    public static void main(String[] args) {
        int[] minutes = {4, 2, 12, 3, 8, 6, 1, 7};
        var trace = new StringBuilder();
        System.out.println("1 minutes " + Arrays.toString(minutes) + " k=3 window max "
                + Arrays.toString(windowMax(minutes, 3, trace)));
        System.out.print(trace);
        System.out.println("2 k=1 " + Arrays.toString(windowMax(minutes, 1, null))
                + ", k=8 " + Arrays.toString(windowMax(minutes, 8, null)));

        QueueStack<String> stack = new QueueStack<>();
        stack.push("a"); stack.push("b"); stack.push("c");
        String first = stack.pop();
        stack.push("d");
        System.out.println("3 stack from a queue: pop " + first + ", pop " + stack.pop() + ", pop " + stack.pop()
                + ", pop " + stack.pop() + ", pop on empty " + stack.pop());

        RingBuffer<Integer> ring = new RingBuffer<>(3);
        boolean a = ring.offer(1), b = ring.offer(2), c = ring.offer(3), d = ring.offer(4);
        System.out.println("4 ring of 3: offer 1 2 3 4 -> " + a + " " + b + " " + c + " " + d + ", " + ring.slots());
        Integer polled = ring.poll();
        boolean e = ring.offer(4);
        System.out.println("  poll " + polled + ", offer 4 -> " + e + ", " + ring.slots());
        System.out.println("  poll " + ring.poll() + ", offerFirst 9 -> " + ring.offerFirst(9) + ", " + ring.slots());
        System.out.println("  poll all: " + ring.poll() + " " + ring.poll() + " " + ring.poll() + " " + ring.poll());
        RingBuffer<Integer> fresh = new RingBuffer<>(3);
        System.out.println("  empty ring of 3: offerFirst 7 -> " + fresh.offerFirst(7) + ", " + fresh.slots());

        System.out.println("5 traps: -1 % 5 = " + (-1 % 5) + ", Math.floorMod(-1, 5) = " + Math.floorMod(-1, 5));
        Deque<Integer> x = new ArrayDeque<>(), y = new ArrayDeque<>();
        x.offer(100); y.offer(100); x.offer(1000); y.offer(1000);
        System.out.println("  Integer == Integer: 100 " + (x.peekFirst() == y.peekFirst()) + ", 1000 "
                + (x.peekLast() == y.peekLast()) + ", 1000 with equals " + x.peekLast().equals(y.peekLast())
                + ", Integer == int 1000 " + (x.peekLast() == 1000));
        try {
            x.offer(null);
        } catch (NullPointerException ex) {
            System.out.println("  ArrayDeque.offer(null) throws NullPointerException");
        }

        Random r = new Random(5);
        boolean ok1 = true, ok2 = true, ok3 = true;
        for (int t = 0; t < 2_000; t++) {
            int n = 1 + r.nextInt(30);
            int[] v = r.ints(n, -5, 6).toArray();
            int k = 1 + r.nextInt(n);
            ok1 &= Arrays.equals(windowMax(v, k, null), windowMaxBrute(v, k));

            QueueStack<Integer> mine = new QueueStack<>();
            Deque<Integer> jdk = new ArrayDeque<>();
            for (int op = 0; op < 40; op++) {
                if (r.nextBoolean()) { mine.push(op); jdk.push(op); }
                else ok2 &= Objects.equals(mine.pop(), jdk.poll());
            }

            int cap = 1 + r.nextInt(5);
            RingBuffer<Integer> rb = new RingBuffer<>(cap);
            Deque<Integer> model = new ArrayDeque<>();
            for (int op = 0; op < 40; op++) {
                int kind = r.nextInt(3);
                if (kind == 0) ok3 &= rb.offer(op) == (model.size() < cap && model.offerLast(op));
                else if (kind == 1) ok3 &= rb.offerFirst(op) == (model.size() < cap && model.offerFirst(op));
                else ok3 &= Objects.equals(rb.poll(), model.pollFirst());
                ok3 &= rb.size() == model.size();
            }
        }
        System.out.println("6 2,000 random cases: window max matches brute force " + ok1
                + ", queue stack matches ArrayDeque " + ok2 + ", ring buffer matches a bounded ArrayDeque " + ok3);

        int n = 200_000;
        int[] rising = new int[n];
        for (int i = 0; i < n; i++) rising[i] = i;
        int[] falling = new int[n];
        for (int i = 0; i < n; i++) falling[i] = n - i;
        int[] m1 = windowMax(rising, 100_000, null), m2 = windowMax(falling, 100_000, null);
        System.out.println("7 n = 200,000, k = 100,000: rising first " + m1[0] + " last " + m1[m1.length - 1]
                + ", falling first " + m2[0] + " last " + m2[m2.length - 1]);
    }
}
```

Output (JDK 25):

```text
1 minutes [4, 2, 12, 3, 8, 6, 1, 7] k=3 window max [12, 12, 12, 8, 8, 7]
  i=0 v=4 deque values [4]
  i=1 v=2 deque values [4, 2]
  i=2 v=12 deque values [12] max 12
  i=3 v=3 deque values [12, 3] max 12
  i=4 v=8 deque values [12, 8] max 12
  i=5 v=6 deque values [8, 6] max 8
  i=6 v=1 deque values [8, 6, 1] max 8
  i=7 v=7 deque values [7] max 7
2 k=1 [4, 2, 12, 3, 8, 6, 1, 7], k=8 [12]
3 stack from a queue: pop c, pop d, pop b, pop a, pop on empty null
4 ring of 3: offer 1 2 3 4 -> true true true false, [1, 2, 3] head=0
  poll 1, offer 4 -> true, [4, 2, 3] head=1
  poll 2, offerFirst 9 -> true, [4, 9, 3] head=1
  poll all: 9 3 4 null
  empty ring of 3: offerFirst 7 -> true, [null, null, 7] head=2
5 traps: -1 % 5 = -1, Math.floorMod(-1, 5) = 4
  Integer == Integer: 100 true, 1000 false, 1000 with equals true, Integer == int 1000 true
  ArrayDeque.offer(null) throws NullPointerException
6 2,000 random cases: window max matches brute force true, queue stack matches ArrayDeque true, ring buffer matches a bounded ArrayDeque true
7 n = 200,000, k = 100,000: rising first 99999 last 199999, falling first 200000 last 100000
```

What to notice:

- **Line 1:** each window's maximum is at the deque's front, and the deque's values always decrease from front to
  back.
- **Line 2:** with k = 1 every value is its own maximum; with k = n there is one window.
- **Line 3:** the last element pushed comes out first, and `pop` on an empty stack returns `null`, like `poll`.
- **Line 4:** the fourth `offer` is refused while the buffer is full. After one `poll`, 4 goes into slot 0, which
  wraps around. The buffer still returns 9, 3, 4 in order.
- **Line 5:** `-1 % 5` is -1, two `Integer` 1000s are not `==`, and `ArrayDeque` rejects `null`.
- **Lines 6 and 7:** the solutions agree with the brute forces, including windows with repeated values, and the
  deque handles inputs that are far too large for the O(n·k) brute force.

## Common mistakes

- Storing values in the deque, then having no way to tell when the front left the window.
- Checking the front only after adding the new index, or forgetting to check it at all.
- Removing from the front of the deque when a smaller value arrives; smaller older values leave from the back.
- In the stack from a queue, rotating `size` times instead of `size - 1`, which puts `x` back at the end.
- Telling "full" from "empty" by `head == tail` alone.
- `(head - 1) % capacity` for a step back, and comparing two `Integer` values with `==`.
- `LinkedList` as a queue with `null` elements, so `poll` returning `null` no longer means "empty".

## Complexity summary

| Problem | Brute force | Better | Extra space |
|---|---|---|---|
| Largest value in every window | O(n·k) | O(n) with a monotonic deque | O(k) for the deque |
| Stack from a queue | n/a | push O(n), pop and peek O(1) (or the reverse) | O(n) |
| Circular buffer | poll O(n) when shifting the array | every operation O(1) | O(capacity) |

## Practice and self-review

1. Change problem 1 to report the **smallest** value in every window. Which comparison changes?
2. Make the stack from a queue rotate on `pop` instead of `push`, and run the same random test against `ArrayDeque`.
3. Add `pollLast` to the circular buffer, so it is a complete deque. Which index does it read?
4. The Practice room exercise for this lesson asks you to report, after each character of a stream, the first
   character seen exactly once so far.

Self-review: why is problem 1 O(n) and not O(n·k), even though the inner `while` loop can remove many indices?

## References

- [Queue (JDK 25 API): the methods that throw and the ones that return a special value; null and LinkedList](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/Queue.html)
- [Deque (JDK 25 API): first and last forms of each operation](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/Deque.html)
- [ArrayDeque (JDK 25 API): faster than Stack and LinkedList, nulls prohibited, not thread-safe](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/ArrayDeque.html)
- [ArrayDeque.java in JDK 25 (the circular array, head, tail and dec)](https://github.com/openjdk/jdk/blob/jdk-25-ga/src/java.base/share/classes/java/util/ArrayDeque.java)
- [ArrayBlockingQueue (JDK 25 API): a bounded blocking queue backed by an array](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/concurrent/ArrayBlockingQueue.html)
- [PriorityQueue (JDK 25 API): O(log n) offer and poll, linear remove(Object)](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/PriorityQueue.html)
- [Integer.valueOf (JDK 25 API): values from -128 to 127 are always cached](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/lang/Integer.html#valueOf(int))
- [Math.floorMod (JDK 25 API): the result has the sign of the divisor](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/lang/Math.html#floorMod(int,int))
- [JLS 25, 15.17.3: Remainder Operator % (negative only if the dividend is negative)](https://docs.oracle.com/javase/specs/jls/se25/html/jls-15.html#jls-15.17.3)
- [JLS 25, 15.21: Equality Operators (numeric and reference equality)](https://docs.oracle.com/javase/specs/jls/se25/html/jls-15.html#jls-15.21)
- Lists used only to choose and rank the problems: [Tech Interview Handbook: queue](https://www.techinterviewhandbook.org/algorithms/queue/)
  and [practice plan](https://www.techinterviewhandbook.org/best-practice-questions/);
  [GeeksforGeeks: queue interview problems](https://www.geeksforgeeks.org/dsa/top-50-problems-on-queue-data-structure-asked-in-sde-interviews/)
  and [queue overview](https://www.geeksforgeeks.org/dsa/queue-data-structure/);
  [NeetCode problem list](https://github.com/neetcode-gh/leetcode)
