**Baseline:** Java 25; everything here also works on Java 21. **Prerequisites:** "Arrays and dynamic arrays: array
rules, a growable array by hand, and how ArrayList works" in this topic.

## What you will learn

- How a linked list stores elements: nodes joined by references, with a head and a tail.
- How to build a doubly linked list by hand, and which operations are O(1) and which are O(n).
- How to reverse a singly linked list in place, the linked-list question interviews ask most.
- How `java.util.LinkedList` works, and why `ArrayList` or `ArrayDeque` is usually the better choice in practice.

Where this shows up: you will rarely write a linked list at work, but you will read code that picked `LinkedList`
and need to judge whether it was right. Linked nodes also sit inside later structures: `HashMap` chains the entries of a bucket through
`next` references, and `LinkedHashMap` keeps a doubly linked list through its entries, which its documentation calls
"well-suited to building LRU caches". Interviewers use linked lists to test careful reference handling.

## Nodes and links

An array keeps its elements in one block of numbered slots. A linked list keeps each element in its own **node**
object, and each node holds a reference to the next node. A **doubly** linked list also holds a reference to the
previous one. The list itself only remembers the first node (the **head**), usually the last (the **tail**), and the
size.

```mermaid
flowchart LR
    accTitle: Inserting into a doubly linked list
    accDescr: The list holds welcome, intro, loops and arrays, with head pointing at welcome and tail at arrays. To insert variables between intro and loops, a new node is created whose prev is intro and whose next is loops; then intro's next and loops' prev are changed to point at the new node. No other node moves.
    H(["head"]) --> W["welcome"]
    W <--> I["intro"]
    I <-. "was linked directly" .-> L["loops"]
    I <--> V["variables (new)"]
    V <--> L
    L <--> A["arrays"]
    T(["tail"]) --> A
```

That shape decides the costs:

- **Ends are O(1).** Adding or removing at the head, or at the tail when you keep a tail reference, changes a few
  references and moves nothing.
- **Linking in is O(1) once you are there.** Inserting `variables` after `intro` changes four references: the new
  node's `prev` and `next`, `intro.next` and `loops.prev`. Nothing shifts, unlike `ArrayList.add(i, e)`.
- **Getting there is O(n).** There is no index arithmetic: to reach element `i` you follow `i` links from the head.
  `get(i)` is O(n), so a `for (int i = 0; i < size; i++) list.get(i)` loop is O(n²).
- **Removing the last element of a singly linked list is O(n),** because you have to walk to the node before it.
  The `prev` reference is what makes `removeLast` O(1) in a doubly linked list.

## Build a doubly linked list

The worked example's `Chain<E>` is a small doubly linked list. Each method does one of three things:

- **Add at an end** (`addFirst`, `addLast`): make a node that points at the old head or tail, then point the old
  end back at it. The only special case is the empty list, where the new node becomes both head and tail.
- **Find a node** (`node(index)`): check the index, then walk from whichever end is nearer. That halves the worst
  case but it is still O(n). Line 2 shows `get(10)` taking 10 hops, `get(990)` taking 9 from the tail, and
  `get(500)` in a list of 1,000 taking 499.
- **Unlink a node**: point its neighbours at each other, fixing `head` or `tail` when the node was at an end, then
  clear the node's own links.

Every edge case in a linked list is about `null`: an empty list, a one-element list, and the first and last node.
Test those three for each method.

Iterate with an iterator, not with indexes. Line 3 visits all 1,000 elements both ways: `get(i)` in a loop follows
249,500 links, and the iterator 1,000, because it keeps a reference to the current node and follows one link per
element.

## Reverse a singly linked list

The interview classic: reverse the list in place and return the new head. Walk the list once with three
references, `prev`, `current` and `next`:

1. Remember `current.next` in `next` before changing anything, or you lose the rest of the list.
2. Point `current.next` back at `prev`.
3. Move both one step forward: `prev = current`, `current = next`.

When `current` is `null`, `prev` is the new head. It is O(n) time and O(1) extra space, and it handles an empty
list and a single node without special cases (line 4). A recursive version is shorter but uses O(n) stack, and a
long list can end in `StackOverflowError`.

## java.util.LinkedList

`LinkedList` is the JDK's "doubly-linked list implementation of the `List` and `Deque` interfaces". Its JDK 25
source has the same `Node` with `item`, `next` and `prev` as `Chain`, and "operations that index into the list will
traverse the list from the beginning or the end, whichever is closer to the specified index". It permits `null`
elements and, like `ArrayList`, has fail-fast iterators and is not synchronized.

Because it implements `Deque`, it works as a queue (`offer`, `poll`) or a stack. Since Java 21 it is also a
sequenced collection (JEP 431): `reversed()` returns a reverse-ordered view. Line 5 uses all of these, and inserts
in the middle through a `ListIterator`, which is where a linked list's O(1) insert is real: the iterator is already
at the node.

`ArrayList` implements the marker interface `RandomAccess` and `LinkedList` does not (line 5). Its documentation
explains why the marker exists: algorithms written for random access lists "can produce quadratic behavior when
applied to sequential access lists (such as LinkedList)". The JDK checks it. For example, `Collections.binarySearch` on
a large list without `RandomAccess` "performs O(n) link traversals".

## Why ArrayList usually wins

| Operation | `ArrayList` | `LinkedList` |
|---|---|---|
| `get(i)`, `set(i, e)` | O(1) | O(n), from the nearer end |
| add or remove at the end | O(1) amortised | O(1) |
| add or remove at the front | O(n): shifts | O(1) |
| add or remove in the middle | O(n): shifts | O(n) to reach the node, then O(1) |
| iteration | O(n) | O(n) |
| memory per element | one reference slot in an array | one `Node` object with three references |

On paper `LinkedList` wins at the front and ties elsewhere. In practice, measured on the machine this was written on
(lines 6 to 8):

- A for-each sum over 100,000 elements was about three times slower with `LinkedList`. Both are O(n), but each step
  follows a reference to a separate `Node` object, where `ArrayList` reads the next slot of one array.
- Summing 10,000 elements with `get(i)` took about 0.5 ms with `ArrayList` and 33 ms with `LinkedList`: O(n) against
  O(n²).
- Adding 20,000 elements at index 0 took about 14 ms with `ArrayList` and 0.3 ms with `LinkedList`. This is the case
  `LinkedList` is built for.

So the choice is usually not `LinkedList`:

- For a list you read by index or iterate, use `ArrayList`.
- For a queue, stack or deque, use `ArrayDeque`, which its documentation says "is likely to be faster than Stack when
  used as a stack, and faster than LinkedList when used as a queue". (`ArrayDeque` does not accept `null`.)
- Keep `LinkedList` for the rare case where you hold an iterator at a position and insert or remove there many
  times.

## Common mistakes

- Looping with `get(i)` over a `LinkedList`: O(n²). Use for-each or an iterator.
- Choosing `LinkedList` "because inserts are O(1)" when the code first has to find the position, which is O(n).
- Forgetting the empty and one-element cases, so `head` or `tail` is left pointing at a removed node.
- Losing the rest of the list during a reversal by overwriting `current.next` before saving it.
- Removing the last element of a singly linked list without walking to the node before it.
- Using `LinkedList` as a queue where `ArrayDeque` would do.

## Worked example

`LinkedLists.java` builds `Chain<E>` and counts the links it follows, reverses a singly linked list, uses
`java.util.LinkedList`, and times three operations against `ArrayList`.

```java
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Iterator;
import java.util.LinkedList;
import java.util.List;
import java.util.ListIterator;
import java.util.Locale;
import java.util.NoSuchElementException;
import java.util.Objects;
import java.util.RandomAccess;
import java.util.StringJoiner;
import java.util.function.LongSupplier;

public class LinkedLists {
    // A doubly linked list built by hand: each node knows the node before it and the node after it.
    static final class Chain<E> implements Iterable<E> {
        private static final class Node<E> {
            E item;
            Node<E> prev, next;

            Node(Node<E> prev, E item, Node<E> next) { this.prev = prev; this.item = item; this.next = next; }
        }

        private Node<E> head, tail;
        private int size;
        long hops;                                       // links followed, for the example

        int size() { return size; }

        void addFirst(E e) {                             // O(1)
            Node<E> n = new Node<>(null, e, head);
            if (head == null) tail = n; else head.prev = n;
            head = n;
            size++;
        }

        void addLast(E e) {                              // O(1): the tail reference avoids a walk
            Node<E> n = new Node<>(tail, e, null);
            if (tail == null) head = n; else tail.next = n;
            tail = n;
            size++;
        }

        E removeFirst() {                                // O(1)
            if (head == null) throw new NoSuchElementException();
            Node<E> n = head;
            unlink(n);
            return n.item;
        }

        E removeLast() {                                 // O(1) only because each node has prev
            if (tail == null) throw new NoSuchElementException();
            Node<E> n = tail;
            unlink(n);
            return n.item;
        }

        private Node<E> node(int index) {               // O(n): walk from the nearer end
            Objects.checkIndex(index, size);
            Node<E> n;
            if (index < size / 2) {
                n = head;
                for (int i = 0; i < index; i++) { n = n.next; hops++; }
            } else {
                n = tail;
                for (int i = size - 1; i > index; i--) { n = n.prev; hops++; }
            }
            return n;
        }

        E get(int index) { return node(index).item; }

        void add(int index, E e) {                       // finding the place is O(n); linking it in is O(1)
            if (index == size) { addLast(e); return; }
            Node<E> after = node(index), before = after.prev;
            Node<E> n = new Node<>(before, e, after);
            after.prev = n;
            if (before == null) head = n; else before.next = n;
            size++;
        }

        E remove(int index) {
            Node<E> n = node(index);
            unlink(n);
            return n.item;
        }

        private void unlink(Node<E> n) {                 // reconnect the neighbours around n
            if (n.prev == null) head = n.next; else n.prev.next = n.next;
            if (n.next == null) tail = n.prev; else n.next.prev = n.prev;
            n.prev = null;
            n.next = null;
            size--;
        }

        @Override
        public Iterator<E> iterator() {
            return new Iterator<>() {
                private Node<E> cursor = head;

                public boolean hasNext() { return cursor != null; }

                public E next() {
                    if (cursor == null) throw new NoSuchElementException();
                    E e = cursor.item;
                    cursor = cursor.next;
                    hops++;
                    return e;
                }
            };
        }

        @Override
        public String toString() {
            StringJoiner s = new StringJoiner(", ", "[", "]");
            for (E e : this) s.add(String.valueOf(e));
            return s.toString();
        }
    }

    // A singly linked node, as in most interview questions.
    static final class SNode {
        final int value;
        SNode next;

        SNode(int value, SNode next) { this.value = value; this.next = next; }
    }

    static SNode reverse(SNode head) {                   // O(n) time, O(1) extra space
        SNode prev = null, current = head;
        while (current != null) {
            SNode next = current.next;                   // remember the rest before cutting the link
            current.next = prev;
            prev = current;
            current = next;
        }
        return prev;
    }

    static String show(SNode head) {
        StringJoiner s = new StringJoiner(" -> ", "", "").setEmptyValue("(empty)");
        for (SNode n = head; n != null; n = n.next) s.add(String.valueOf(n.value));
        return s.toString();
    }

    static double medianMillis(LongSupplier task, long[] sink, int runs) {
        double[] ms = new double[runs];
        for (int i = 0; i < runs; i++) {
            long start = System.nanoTime();
            sink[0] += task.getAsLong();                 // use the result, so the work cannot be skipped
            ms[i] = (System.nanoTime() - start) / 1e6;
        }
        Arrays.sort(ms);
        return ms[runs / 2];
    }

    static long sumByIndex(List<Integer> list) {
        long sum = 0;
        for (int i = 0; i < list.size(); i++) sum += list.get(i);
        return sum;
    }

    static long sumForEach(List<Integer> list) {
        long sum = 0;
        for (int x : list) sum += x;
        return sum;
    }

    static long fillAtFront(List<Integer> list, int n) {
        list.clear();
        for (int i = 0; i < n; i++) list.add(0, i);
        return list.size();
    }

    public static void main(String[] args) {
        Chain<String> lessons = new Chain<>();
        for (String s : List.of("intro", "loops", "arrays")) lessons.addLast(s);
        lessons.addFirst("welcome");
        lessons.add(2, "variables");
        String before = lessons.toString();
        String removed = lessons.removeFirst() + ", " + lessons.removeLast() + ", " + lessons.remove(1);
        System.out.println("1 " + before + "; removed " + removed + "; left " + lessons + " (size " + lessons.size() + ")");

        Chain<Integer> ids = new Chain<>();
        for (int i = 0; i < 1_000; i++) ids.addLast(i);
        StringJoiner hops = new StringJoiner(", ");
        for (int index : new int[] {10, 990, 500}) {
            ids.hops = 0;
            ids.get(index);
            hops.add("get(" + index + ") " + ids.hops);
        }
        System.out.println("2 hops in a list of 1,000: " + hops);

        ids.hops = 0;
        for (int i = 0; i < ids.size(); i++) ids.get(i);
        long byIndex = ids.hops;
        ids.hops = 0;
        for (int ignored : ids) { }
        System.out.printf(Locale.ROOT, "3 visiting all 1,000: get(i) in a loop %,d hops, iterator %,d%n", byIndex, ids.hops);

        SNode list = new SNode(1, new SNode(2, new SNode(3, new SNode(4, null))));
        System.out.println("4 reverse " + show(list) + " gives " + show(reverse(list))
                + "; one node " + show(reverse(new SNode(7, null))) + "; empty " + show(reverse(null)));

        LinkedList<String> queue = new LinkedList<>(List.of("asha", "ben", "chen"));
        queue.offer("dev");
        String polled = queue.poll();
        ListIterator<String> it = queue.listIterator();
        it.next();                                       // step past "ben"
        it.add("bina");                                  // O(1) once the iterator is in place
        System.out.println("5 LinkedList: polled " + polled + ", after listIterator add " + queue + ", reversed " + queue.reversed()
                + "; RandomAccess: ArrayList " + (new ArrayList<>() instanceof RandomAccess)
                + ", LinkedList " + (queue instanceof RandomAccess));

        List<Integer> array = new ArrayList<>(), linked = new LinkedList<>();
        for (int i = 0; i < 100_000; i++) { array.add(i); linked.add(i); }
        List<Integer> arraySmall = new ArrayList<>(array.subList(0, 10_000)), linkedSmall = new LinkedList<>(arraySmall);
        long[] sink = new long[1];
        for (int i = 0; i < 3; i++) {                    // warm-up
            sumForEach(array); sumForEach(linked); sumByIndex(arraySmall); sumByIndex(linkedSmall);
            fillAtFront(new ArrayList<>(), 20_000); fillAtFront(new LinkedList<>(), 20_000);
        }
        System.out.printf(Locale.ROOT, "6 for-each sum of 100,000: ArrayList %.2f ms, LinkedList %.2f ms%n",
                medianMillis(() -> sumForEach(array), sink, 5), medianMillis(() -> sumForEach(linked), sink, 5));
        System.out.printf(Locale.ROOT, "7 get(i) sum of 10,000: ArrayList %.2f ms, LinkedList %.2f ms%n",
                medianMillis(() -> sumByIndex(arraySmall), sink, 5), medianMillis(() -> sumByIndex(linkedSmall), sink, 5));
        System.out.printf(Locale.ROOT, "8 add(0, x) 20,000 times: ArrayList %.2f ms, LinkedList %.2f ms%n",
                medianMillis(() -> fillAtFront(new ArrayList<>(), 20_000), sink, 5),
                medianMillis(() -> fillAtFront(new LinkedList<>(), 20_000), sink, 5));
        System.out.println("9 results used: " + (sink[0] > 0));
    }
}
```

Output (JDK 25; lines 1 to 5 are the same on JDK 21). Lines 6 to 8 are timings, so they change from run to run:

```text
1 [welcome, intro, variables, loops, arrays]; removed welcome, arrays, variables; left [intro, loops] (size 2)
2 hops in a list of 1,000: get(10) 10, get(990) 9, get(500) 499
3 visiting all 1,000: get(i) in a loop 249,500 hops, iterator 1,000
4 reverse 1 -> 2 -> 3 -> 4 gives 4 -> 3 -> 2 -> 1; one node 7; empty (empty)
5 LinkedList: polled asha, after listIterator add [ben, bina, chen, dev], reversed [dev, chen, bina, ben]; RandomAccess: ArrayList true, LinkedList false
6 for-each sum of 100,000: <varies; ArrayList 0.54 ms, LinkedList 1.82 ms when this was written>
7 get(i) sum of 10,000: <varies; ArrayList 0.53 ms, LinkedList 33.13 ms when this was written>
8 add(0, x) 20,000 times: <varies; ArrayList 14.09 ms, LinkedList 0.29 ms when this was written>
9 results used: true
```

What to notice:

- **Line 1:** adds at both ends and in the middle, then removes from both ends and by index, without moving any
  other element.
- **Line 2:** walking from the nearer end makes `get(990)` cheap, but the middle of the list is still about n / 2
  hops away.
- **Line 3:** 249,500 hops for an index loop against 1,000 for the iterator.
- **Line 4:** the three-reference reversal works for four nodes, one node and an empty list.
- **Line 5:** `LinkedList` as a queue, a `ListIterator` insert, the `reversed()` view, and `RandomAccess`.
- **Lines 6 to 8:** `ArrayList` wins at iteration and by a wide margin at indexing; `LinkedList` wins at the front.
- **Line 9:** the results were used, so no timed call could be skipped.

## Practice and self-review

1. Add `contains(Object)` and `indexOf(Object)` to `Chain` and state their cost.
2. Write `reverse` for `Chain` itself (swap each node's `prev` and `next`, then swap `head` and `tail`).
3. Write a recursive `reverse` for `SNode` and find the list length at which it throws `StackOverflowError` on your
   machine.
4. The Practice room exercise for this lesson asks you to remove many elements from a linked list in one pass and to
   count the links followed against `remove(i)` in a loop.

Self-review: why is inserting into the middle of a `LinkedList` O(1) with a `ListIterator` but O(n) with
`add(index, e)`?

## References

- [LinkedList (JDK 25 API): doubly-linked List and Deque, indexing from the nearer end, reversed since 21](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/LinkedList.html)
- [LinkedList.java in JDK 25 (Node with item, next and prev; node(index))](https://github.com/openjdk/jdk/blob/jdk-25-ga/src/java.base/share/classes/java/util/LinkedList.java)
- [RandomAccess (JDK 25 API): quadratic behaviour on sequential access lists](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/RandomAccess.html)
- [Collections.binarySearch (JDK 25 API): O(n) link traversals without RandomAccess](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/Collections.html#binarySearch(java.util.List,T))
- [ListIterator.add (JDK 25 API)](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/ListIterator.html#add(E))
- [ArrayDeque (JDK 25 API): faster than LinkedList as a queue; no null elements](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/ArrayDeque.html)
- [ArrayList (JDK 25 API): constant-time get and set, amortized constant-time add](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/ArrayList.html)
- [LinkedHashMap (JDK 25 API): a doubly-linked list through its entries, well-suited to LRU caches](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/LinkedHashMap.html)
- [HashMap.java in JDK 25 (Node with a next reference)](https://github.com/openjdk/jdk/blob/jdk-25-ga/src/java.base/share/classes/java/util/HashMap.java)
- [JEP 431: Sequenced Collections (Java 21)](https://openjdk.org/jeps/431)
