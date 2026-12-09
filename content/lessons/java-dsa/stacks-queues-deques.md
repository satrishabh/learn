**Baseline:** Java 25; everything here also works on Java 21. **Prerequisites:** "Linked lists: nodes and links by
hand, reversing a list, and why ArrayList usually wins" in this topic.

## What you will learn

- What stacks, queues and deques are, and the operations each one promises.
- How to build a growable circular deque on an array, the way `ArrayDeque` works.
- Why `ArrayDeque` replaces `Stack` (and usually `LinkedList`), and how the throw-or-return method pairs of `Queue`
  and `Deque` behave.
- The monotonic stack and the monotonic queue, two patterns that turn "for each element, look at the others" from
  O(n²) into O(n).

Where this shows up: undo history, back and forward navigation, a queue of submissions waiting to be graded,
breadth-first search (a later lesson in this topic), and parsing nested brackets. Interviews ask for all of these,
and code reviews still flag `new Stack<>()`.

## Three shapes, three contracts

- A **stack** is last in, first out (LIFO): `push` adds on top, `pop` removes the top, `peek` looks at it.
- A **queue** is first in, first out (FIFO): add at the back, remove from the front.
- A **deque** ("double-ended queue") adds and removes at both ends, so it can act as either.

All of these operations are O(1) in a good implementation. Searching for an element in the middle is not what they
are for, and it is O(n).

## A circular deque by hand

A deque on a plain array has a problem: removing from the front would shift every element (O(n)), and adding at
the front has no room. The fix is to let the elements **wrap around**. Keep `head`, the index of the first element,
and `size`; element `i` lives at `(head + i) % capacity`. Removing from the front just moves `head` forward;
adding at the front moves it back, wrapping from 0 to the last slot.

```mermaid
flowchart LR
    accTitle: A circular deque of capacity 4
    accDescr: The array slots 0 to 3 hold e, b, c and d, and head is 1. Reading in order from head gives b at slot 1, c at slot 2, d at slot 3 and then wraps around to e at slot 0. When the array is full, it grows by copying the elements in order into a larger array that starts at slot 0.
    S1["slot 1: b (head)"] --> S2["slot 2: c"] --> S3["slot 3: d"] --> S0["slot 0: e"]
    S0 -. "full: grow and copy in order" .-> G["new array: b c d e _ _ _ _"]
```

The worked example's `RingDeque<E>`:

- **`addLast`** writes at `(head + size) % capacity`. **`addFirst`** sets `head = Math.floorMod(head - 1,
  capacity)`. `floorMod` returns a value in `0..capacity - 1` even when `head - 1` is `-1`; the `%` operator would
  give `-1`.
- **`pollFirst`** and **`pollLast`** read the element at the end, clear its slot (so it can be garbage-collected),
  and move `head` or shrink `size`. They return `null` on an empty deque, so `null` elements are rejected:
  otherwise `null` would mean both "empty" and "a stored null". The `Deque` documentation gives the same reason for
  discouraging nulls in any deque.
- **`grow`** doubles the array and copies the elements in order, so the new array starts at slot 0.

Line 1 shows the wrap: after `a` was removed and `d` and `e` added, the array is `[e, b, c, d]` with `head=1`. Line
2 adds at the front of a full deque: it grows, copies the elements in order and puts `z` in the last slot,
`head=7`. Every operation is O(1), with growth amortised as for `ArrayList`. Line 3 uses the same class as a stack
(add and remove at the front) and as a queue (add at the back, remove at the front).

`ArrayDeque` is this design. Its JDK 25 source keeps `head` and `tail` indexes into an array that wraps around.
The no-argument constructor makes room for 16 elements. When the array fills it grows, doubling while it is small
and by 50% after that.

## ArrayDeque over Stack

`java.util.Stack` dates from Java 1.0. It extends `Vector`, which is synchronized: a synchronized method
acquires a lock before it runs (JLS 8.4.3.6), even when only one thread uses the stack. Because it is a `Vector`, it
also exposes index operations that a stack should not have. The `Stack` documentation itself says the `Deque`
interface "should be used in preference to this class", and the `Deque` documentation maps the methods:

| `Stack` | `Deque` equivalent |
|---|---|
| `push(e)` | `push(e)`, which is `addFirst(e)` |
| `pop()` | `pop()`, which is `removeFirst()` |
| `peek()` | `peek()`, which is `peekFirst()` |

`ArrayDeque`'s documentation adds that it "is likely to be faster than Stack when used as a stack, and faster than
LinkedList when used as a queue". It is not thread-safe, and null elements are prohibited.

Two differences show up when you switch (lines 4 and 5):

- **Iteration order.** `Stack` prints and iterates bottom to top (`[1, 2, 3]`), because it is a `Vector` with the top
  at the end. An `ArrayDeque` used as a stack pushes at the front, so it prints top first (`[3, 2, 1]`). Both pop `3`.
- **Empty behaviour.** `Stack.peek()` throws `EmptyStackException`. `ArrayDeque.peek()` returns `null`;
  `ArrayDeque.pop()` throws `NoSuchElementException`. `push(null)` throws `NullPointerException`.

For a deque shared between threads, `java.util.concurrent` has `ConcurrentLinkedDeque` (unbounded, no blocking) and
`LinkedBlockingDeque` (optionally bounded, with blocking operations).

## Throw or return: the Queue and Deque method pairs

`Queue` gives every operation two forms. One throws an exception when it cannot act, and the other returns a
special value:

| | Throws an exception | Returns a special value |
|---|---|---|
| Insert | `add(e)` | `offer(e)`: `false` if there is no room |
| Remove | `remove()` | `poll()`: `null` if empty |
| Examine | `element()` | `peek()`: `null` if empty |

`Deque` has the same pairs for each end (`addFirst` and `offerFirst`, `removeLast` and `pollLast`, and so on). An
`ArrayDeque` never runs out of room, so `add` and `offer` only differ on a bounded queue. Line 6 uses an
`ArrayBlockingQueue` of capacity 1: `add` throws `IllegalStateException: Queue full`, `offer` returns `false`.
On the empty queue, `remove` and `element` throw `NoSuchElementException`, while `poll` and `peek` return `null`.

Pick by meaning: if an empty queue is a bug, use the throwing form; if it is a normal state you check for, use
`poll` and `peek`.

## Monotonic stacks and queues

Some questions ask, for every element, about the elements after it or around it: "the next higher score", "the best
score in each 3-day window". Comparing every pair is O(n²). Keeping a deque whose contents stay in sorted order (a
**monotonic** stack or queue) makes it O(n), because each index is added once and removed at most once.

- **Monotonic stack, next higher score.** Keep the indexes still waiting for an answer; their scores never increase
  from the bottom of the stack to the top. When a higher score arrives, pop every waiting index with a lower score:
  this score is their answer. Then push the new index.
- **Monotonic queue, best in each window.** Keep candidate indexes with decreasing scores from front to back. Drop the
  front when it leaves the window. Before adding a new index, drop from the back every candidate whose score is not
  higher, because it can never be the best again. The front is always the best of the window.

Line 7 runs both on `[61, 58, 70, 64, 66, 80, 75]`: next higher `[70, 70, 80, 66, 80, -1, -1]`, best of each 3 days
`[70, 70, 70, 80, 80]`. Both are O(n) time and O(n) extra space. The topic "Java DSA Interviews: Coding Rounds by
Pattern" practises these patterns on interview problems in "Monotonic stacks: days until a higher value, spans and the
largest rectangle" and "Queues and deques: the largest value in every window, a stack from a queue and a circular
buffer".

## Common mistakes

- Using `Stack` in new code, or `LinkedList` as a queue, where `ArrayDeque` fits.
- Expecting `Stack` and `ArrayDeque` to iterate in the same order after switching.
- Calling `pop()` or `remove()` without checking for empty, when empty is a normal state (use `poll`).
- Storing `null` in an `ArrayDeque`; it throws, and `poll` uses `null` to mean "empty".
- Computing a wrapped index with `%` on a negative number; use `Math.floorMod`.
- Writing the "next higher" question as two nested loops instead of one pass with a monotonic stack.
- Popping from a monotonic stack with the wrong comparison (`<` against `<=`), which changes how equal values are
  treated. Decide what "higher" means for ties and test a case with them.

## Worked example

`StacksQueues.java` builds `RingDeque<E>` and shows its array after wrapping and growing, uses it as a stack and a
queue, compares `Stack` with `ArrayDeque`, exercises the `Queue` method pairs on a bounded queue, and runs a
monotonic stack and a monotonic queue.

```java
import java.util.ArrayDeque;
import java.util.Arrays;
import java.util.Deque;
import java.util.Objects;
import java.util.Queue;
import java.util.Stack;
import java.util.StringJoiner;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.function.Supplier;

public class StacksQueues {
    // A growable circular deque: head is the index of the first element, and indexes wrap around the array.
    static final class RingDeque<E> {
        private Object[] es = new Object[4];
        private int head, size;

        int size() { return size; }

        void addFirst(E e) {                             // O(1) amortised
            Objects.requireNonNull(e);                   // like ArrayDeque: null would be ambiguous with "empty"
            if (size == es.length) grow();
            head = Math.floorMod(head - 1, es.length);   // step back, wrapping from 0 to the last slot
            es[head] = e;
            size++;
        }

        void addLast(E e) {                              // O(1) amortised
            Objects.requireNonNull(e);
            if (size == es.length) grow();
            es[(head + size) % es.length] = e;
            size++;
        }

        @SuppressWarnings("unchecked")
        E pollFirst() {                                  // O(1); null when empty
            if (size == 0) return null;
            E e = (E) es[head];
            es[head] = null;
            head = (head + 1) % es.length;
            size--;
            return e;
        }

        @SuppressWarnings("unchecked")
        E pollLast() {                                   // O(1); null when empty
            if (size == 0) return null;
            int last = (head + size - 1) % es.length;
            E e = (E) es[last];
            es[last] = null;
            size--;
            return e;
        }

        private void grow() {                            // copy in order, so the new array starts at index 0
            Object[] bigger = new Object[es.length * 2];
            for (int i = 0; i < size; i++) bigger[i] = es[(head + i) % es.length];
            es = bigger;
            head = 0;
        }

        String layout() { return Arrays.toString(es) + " head=" + head; }

        @Override
        public String toString() {
            StringJoiner s = new StringJoiner(", ", "[", "]");
            for (int i = 0; i < size; i++) s.add(String.valueOf(es[(head + i) % es.length]));
            return s.toString();
        }
    }

    static String attempt(Supplier<Object> action) {
        try {
            return String.valueOf(action.get());
        } catch (RuntimeException e) {
            return e.getMessage() == null ? e.getClass().getSimpleName() : e.getClass().getSimpleName() + ": " + e.getMessage();
        }
    }

    // Monotonic stack: for each score, the next later score that is higher (-1 if none). O(n): each index is pushed and popped once.
    static int[] nextHigher(int[] scores) {
        int[] answer = new int[scores.length];
        Arrays.fill(answer, -1);
        Deque<Integer> waiting = new ArrayDeque<>();     // indexes whose answer is unknown; their scores never increase going up
        for (int i = 0; i < scores.length; i++) {
            while (!waiting.isEmpty() && scores[waiting.peek()] < scores[i]) answer[waiting.pop()] = scores[i];
            waiting.push(i);
        }
        return answer;
    }

    // Monotonic queue: the best score in every window of k days. O(n): each index enters and leaves once.
    static int[] bestInWindow(int[] scores, int k) {
        int[] best = new int[scores.length - k + 1];
        Deque<Integer> candidates = new ArrayDeque<>();  // indexes, front = best of the window; scores decrease front to back
        for (int i = 0; i < scores.length; i++) {
            if (!candidates.isEmpty() && candidates.peekFirst() <= i - k) candidates.pollFirst();   // left the window
            while (!candidates.isEmpty() && scores[candidates.peekLast()] <= scores[i]) candidates.pollLast();
            candidates.addLast(i);
            if (i >= k - 1) best[i - k + 1] = scores[candidates.peekFirst()];
        }
        return best;
    }

    public static void main(String[] args) {
        RingDeque<String> ring = new RingDeque<>();
        for (String s : new String[] {"a", "b", "c"}) ring.addLast(s);
        ring.pollFirst();
        ring.addLast("d");
        ring.addLast("e");                               // wraps around to index 0
        System.out.println("1 after wrapping: " + ring.layout() + ", in order " + ring);
        ring.addFirst("z");                              // full, so it grows first
        System.out.println("2 addFirst when full: " + ring.layout() + ", in order " + ring);

        RingDeque<String> undo = new RingDeque<>(), grading = new RingDeque<>();
        for (String action : new String[] {"type", "bold", "delete"}) undo.addFirst(action);
        for (String learner : new String[] {"asha", "ben", "chen"}) grading.addLast(learner);
        StringJoiner undone = new StringJoiner(", "), graded = new StringJoiner(", ");
        while (undo.size() > 0) undone.add(undo.pollFirst());
        while (grading.size() > 0) graded.add(grading.pollFirst());
        System.out.println("3 as a stack, undo order: " + undone + "; as a queue, grading order: " + graded);

        Stack<Integer> legacy = new Stack<>();
        Deque<Integer> stack = new ArrayDeque<>();
        for (int i = 1; i <= 3; i++) { legacy.push(i); stack.push(i); }
        System.out.println("4 after push 1, 2, 3: Stack prints " + legacy + ", ArrayDeque prints " + stack
                + "; both pop " + legacy.pop() + " and " + stack.pop());
        Stack<Integer> emptyLegacy = new Stack<>();
        Deque<Integer> empty = new ArrayDeque<>();
        System.out.println("5 empty: Stack.peek " + attempt(emptyLegacy::peek) + ", ArrayDeque.peek " + attempt(empty::peek)
                + ", ArrayDeque.pop " + attempt(empty::pop) + ", push(null) " + attempt(() -> { empty.push(null); return "ok"; }));

        Queue<String> bounded = new ArrayBlockingQueue<>(1);
        bounded.add("asha");
        System.out.println("6 full queue of 1: add " + attempt(() -> bounded.add("ben")) + ", offer " + bounded.offer("ben")
                + "; after poll " + bounded.poll() + ": remove " + attempt(bounded::remove) + ", poll " + bounded.poll()
                + ", element " + attempt(bounded::element) + ", peek " + bounded.peek());

        int[] scores = {61, 58, 70, 64, 66, 80, 75};
        System.out.println("7 scores " + Arrays.toString(scores) + ": next higher " + Arrays.toString(nextHigher(scores))
                + ", best of each 3 days " + Arrays.toString(bestInWindow(scores, 3)));
    }
}
```

Output (JDK 25; the same on JDK 21):

```text
1 after wrapping: [e, b, c, d] head=1, in order [b, c, d, e]
2 addFirst when full: [b, c, d, e, null, null, null, z] head=7, in order [z, b, c, d, e]
3 as a stack, undo order: delete, bold, type; as a queue, grading order: asha, ben, chen
4 after push 1, 2, 3: Stack prints [1, 2, 3], ArrayDeque prints [3, 2, 1]; both pop 3 and 3
5 empty: Stack.peek EmptyStackException, ArrayDeque.peek null, ArrayDeque.pop NoSuchElementException, push(null) NullPointerException
6 full queue of 1: add IllegalStateException: Queue full, offer false; after poll asha: remove NoSuchElementException, poll null, element NoSuchElementException, peek null
7 scores [61, 58, 70, 64, 66, 80, 75]: next higher [70, 70, 80, 66, 80, -1, -1], best of each 3 days [70, 70, 70, 80, 80]
```

What to notice:

- **Lines 1 and 2:** elements wrap around the array, and growing copies them back into order from slot 0.
- **Line 3:** one class, two disciplines: add and remove at the same end for a stack, opposite ends for a queue.
- **Line 4:** the same pushes print in opposite orders in `Stack` and `ArrayDeque`.
- **Line 5:** `Stack.peek` throws when empty; `ArrayDeque.peek` returns `null` and `ArrayDeque.pop` throws.
- **Line 6:** each `Queue` operation in its throwing and its returning form.
- **Line 7:** both monotonic patterns, each in one pass.

## Practice and self-review

1. Add `peekFirst`, `peekLast` and an iterator to `RingDeque`, and make the iterator fail-fast.
2. Make `RingDeque` shrink to half its capacity when it is a quarter full. Why a quarter and not a half?
3. Change `nextHigher` to return how many days until a higher score instead of the score.
4. The Practice room exercise for this lesson asks you to build back and forward navigation for the lesson viewer
   with two deques.

Self-review: why does an `ArrayDeque` used as a stack print `[3, 2, 1]` while a `Stack` prints `[1, 2, 3]`?

## References

- [ArrayDeque (JDK 25 API): resizable, not thread-safe, null prohibited, faster than Stack and LinkedList, initial room for 16](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/ArrayDeque.html)
- [ArrayDeque.java in JDK 25 (head and tail indexes, grow)](https://github.com/openjdk/jdk/blob/jdk-25-ga/src/java.base/share/classes/java/util/ArrayDeque.java)
- [Stack (JDK 25 API): extends Vector; use Deque in preference](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/Stack.html)
- [Vector (JDK 25 API): synchronized](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/Vector.html)
- [JLS 25, 8.4.3.6: synchronized methods](https://docs.oracle.com/javase/specs/jls/se25/html/jls-8.html#jls-8.4.3.6)
- [Deque (JDK 25 API): method summary and the Stack comparison table](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/Deque.html)
- [Queue (JDK 25 API): summary of Queue methods](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/Queue.html)
- [ArrayBlockingQueue (JDK 25 API): a bounded queue; add throws IllegalStateException when full](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/concurrent/ArrayBlockingQueue.html)
- [ConcurrentLinkedDeque (JDK 25 API)](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/concurrent/ConcurrentLinkedDeque.html) and [LinkedBlockingDeque (JDK 25 API)](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/concurrent/LinkedBlockingDeque.html)
- [Math.floorMod (JDK 25 API)](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/lang/Math.html#floorMod(int,int))
