**Baseline:** Java 25; everything here also works on Java 21. **Prerequisites:** "Binary search: first and last
position, rotated arrays and searching the answer space" in this topic.

## What you will learn

- The three moves behind almost every linked-list question: **reversing** with three pointers, **fast and slow
  pointers**, and **relinking** behind a dummy node.
- Six problems, each with its brute force, the better solution and both costs:
  - reverse a list, iteratively and recursively
  - the middle node, whether a list loops, and where the loop starts
  - remove the k-th node from the end in one pass
  - merge two sorted lists
  - reorder a list as first, last, second, second-to-last, and check a palindrome
  - the first node two lists share
- What `java.util.LinkedList` costs, how `LinkedHashMap` gives you an LRU cache, and the Java traps: recursion depth,
  removing inside a for-each loop, and comparing nodes by value instead of by reference.

**How the problems were chosen.** We read the Tech Interview Handbook's linked-list page and study plan, the
linked-list group of the NeetCode problem list, and GeeksforGeeks' list of linked-list interview problems.
InterviewBit's page could not be read.

- Reversing a list, detecting a cycle, the middle node, merging two sorted lists and merging k sorted lists were on
  all four. Merging k lists needs a heap, so it belongs to the heaps lesson later in this topic.
- Removing the n-th node from the end was on three.
- Reordering, palindrome check, the shared node of two lists, rotating, reversing in groups of k and the LRU cache
  were on two each.

The problems below are written for this site. Rotating a list is this lesson's practice exercise.

## The node you are given

Interviewers usually hand you a bare node class, not `java.util.LinkedList`:

```java
static final class Node {
    int val;
    Node next;
    Node(int val, Node next) { this.val = val; this.next = next; }
}
```

Three habits prevent most bugs:
- **Save `next` before you change it.** Once `curr.next` points elsewhere, the rest of the list is gone unless you
  kept a reference.
- **Use a dummy node** when the head itself may change (removing it, merging, building a new list). The dummy gives
  the real head a node before it, so the head needs no special case, and you return `dummy.next`.
- **Test the small cases out loud:** an empty list, one node, two nodes, and the node at each end.

## Problem 1: reverse a list

**Problem.** A learner's activity trail is a singly linked list, oldest first. Return it newest first, reusing the
same nodes.

**Brute force:** copy the values into an `ArrayList`, then write them back in reverse. O(n) time and O(n) extra
space.

**Better: three pointers.** Walk the list once with `prev`, `curr` and `next`. Each step saves `curr.next`, points
`curr` back at `prev`, and moves both forward. When `curr` is `null`, `prev` is the new head. O(n) time, O(1) extra
space.

```mermaid
flowchart LR
  subgraph before["Before a step"]
    P1["prev: 1"] ~~~ C1["curr: 2"] --> N1["3"] --> M1["4"]
  end
  subgraph after["After the step"]
    C2["2"] --> P2["1"]
    PR["prev now: 2"] ~~~ CU["curr now: 3"] --> M2["4"]
  end
  before --> after
```

**Recursively:** reverse everything after the head, then make the old second node point back at the head. It is
shorter, but it uses one stack frame per node, which is O(n) space and a `StackOverflowError` on a long list. The
worked example shows that on a million nodes.

**Likely follow-ups:** reverse only the nodes from position `left` to `right` in one pass (stop before `left`,
reverse `right − left + 1` nodes, then reconnect both ends), and reverse every group of k nodes. Both reuse this
loop.

## Problem 2: fast and slow pointers

**(a) The middle node.** Move `slow` one node and `fast` two nodes per step. When `fast` reaches the end, `slow` is
in the middle. With `while (fast != null && fast.next != null)`, an even-length list gives the **second** of its two
middles; `while (fast.next != null && fast.next.next != null)` gives the first. Say which one you return. O(n) time,
O(1) space, against O(n) space for copying into an array.

**(b) Does the list loop?** Lessons in a course chain point to the next lesson, and a bad import made one point back
to an earlier one. A brute force remembers every node in a `HashSet` and stops at the first one it sees twice: O(n)
time and O(n) space. Floyd's method uses the same two pointers instead. Without a loop, `fast` reaches `null`. With
one, once both pointers are inside the loop, `fast` gains one node per step, so it reaches `slow` within one lap.
O(n) time, O(1) space.

**(c) Where does the loop start?** After they meet, put one pointer back at the head and move both one node at a
time. They meet again at the first node of the loop.

Why: say the loop starts `a` nodes from the head, they meet `b` nodes into the loop, and the loop has `c` nodes.
`slow` walked `a + b` and `fast` twice that, and the difference is whole laps: `a + b = k·c` for some `k`. So from
the meeting point, `a` more steps make `k` whole laps less `b` steps, which ends at the loop's start. `a` steps from
the head end there too.

```mermaid
flowchart LR
  H["head: 10"] --> S["20: the loop starts here"] --> B["30"] --> C["40"] --> D["50"]
  D -->|"points back"| S
```

**Compare nodes by reference.** `slow == fast` asks whether they are the same node, which is what Floyd needs.
Comparing `slow.val == fast.val` gives false answers as soon as two nodes hold the same value.

**Likely follow-ups:** the length of the loop (from the meeting point, count steps until you return), and finding
the repeated number in an array of n + 1 values from 1 to n by treating each value as a pointer to an index.

## Problem 3: remove the k-th node from the end

**Problem.** Remove the k-th most recent entry (1 is the last) from an activity trail, in one pass.

**Brute force:** count the nodes, then walk `n − k` nodes and unlink the next one. Two passes, O(n) time, O(1)
space, and acceptable. The one-pass version is what the interviewer is usually after.

**One pass with a gap.** Start `lead` and `trail` at a dummy node. Move `lead` k nodes ahead, then move both until
`lead.next` is `null`. `trail` now sits just before the node to remove. The dummy matters when k equals the length:
the head is removed and `trail` is the dummy itself. O(n) time, O(1) space.

## Problem 4: merge two sorted lists

**Problem.** Two learners' completed lessons are sorted lists of lesson numbers. Merge them into one sorted list,
reusing the nodes.

**Brute force:** copy both into an array, sort it and build a new list: O((m + n) log(m + n)) time and O(m + n)
space.

**Better:** keep a `tail`, starting at a dummy. Attach the smaller of the two heads and advance it. When one list
runs out, attach the rest of the other in one step. O(m + n) time, O(1) extra space. Taking the left node on ties
(`<=`) keeps equal values in their original order.

**Likely follow-ups:** sorting a whole list by merge sort (find the middle, split, sort both halves, merge) in
O(n log n) time; and merging k sorted lists, which the heaps lesson solves with a priority queue.

## Problem 5: reorder, and the palindrome check

**Problem.** Turn a revision playlist `L0, L1, ..., Ln` into `L0, Ln, L1, Ln−1, ...` in place, so easy and hard
lessons alternate.

**Brute force:** put the nodes in an `ArrayList` and relink them with one index from each end: O(n) time and O(n)
space.

**Better: the three moves together.** Find the first middle with fast and slow pointers, cut the list there,
reverse the second half, then weave the two halves together. O(n) time, O(1) space. Forgetting the cut leaves the
middle node pointing into the reversed half, and the result loops.

**The palindrome check** is the same first two steps: reverse the second half and compare it with the first. An
interviewer may ask whether you changed their input. Reverse the second half back before you return, as the worked
example does.

## Problem 6: the first node two lists share

**Problem.** Two learning paths are linked lists that may join at some lesson and share every lesson after it.
Return the first shared node, or `null`.

**Brute force:** put every node of the first list in a set (by identity), then walk the second list and return the
first node in the set. O(m + n) time, O(m) space.

**Better: switch heads.** Walk `p` along the first list and `q` along the second. When either reaches the end, send
it to the start of the **other** list. Say the first list has `x` nodes of its own, the second has `y`, and they
share `z`. Both pointers walk `x + y + z` nodes before they meet at the first shared node, or meet at `null` when
`z` is 0. O(m + n) time, O(1) space.

## Java's own linked structures

`java.util.LinkedList` is a doubly linked list that implements both `List` and `Deque`. Its documentation says
operations that use an index traverse the list from whichever end is closer to it. So `get(i)` in a loop over
the whole list costs O(n²) in total; use an iterator or a for-each loop. It is not synchronized. Since Java 21 (JEP 431, sequenced collections) it also has `reversed()`, a view of the
list in reverse order.

**The LRU cache** comes up as a design question: keep the most recently used n entries and drop the least recently
used one. In Java, `LinkedHashMap` does both jobs. Its three-argument constructor with `accessOrder = true` keeps
entries from least to most recently accessed, and its documentation calls such a map "well-suited to building LRU
caches". Overriding `removeEldestEntry` drops the eldest entry after an insertion. Be ready to build it by hand as
well: a `HashMap` from key to node, plus a doubly linked list with a dummy head and tail, for O(1) get and put.

```java
import java.util.*;

public class RecentLessons {

    /** An LRU cache: access order plus a size rule for the eldest entry. */
    static <K, V> Map<K, V> lruCache(int capacity) {
        return new LinkedHashMap<>(16, 0.75f, true) {   // true = access order
            @Override
            protected boolean removeEldestEntry(Map.Entry<K, V> eldest) {
                return size() > capacity;
            }
        };
    }

    public static void main(String[] args) {
        Map<String, String> recent = lruCache(3);
        recent.put("streams", "Streams");
        recent.put("records", "Records");
        recent.put("generics", "Generics");
        recent.get("streams");                  // streams becomes the most recent
        recent.put("lambdas", "Lambdas");       // evicts the least recent: records
        System.out.println("recently opened: " + recent.keySet());

        LinkedList<String> trail = new LinkedList<>(List.of("intro", "setup", "loops", "arrays"));
        try {
            for (String lesson : trail)
                if (lesson.equals("intro")) trail.remove(lesson);
        } catch (ConcurrentModificationException e) {
            System.out.println("remove inside for-each: " + e.getClass().getSimpleName() + ", list now " + trail);
        }
        trail.removeIf(lesson -> lesson.startsWith("s"));
        System.out.println("after removeIf: " + trail);
        System.out.println("reversed view: " + trail.reversed());
    }
}
```

Output on Java 25 (Java 21 prints the same):

```text
recently opened: [generics, streams, lambdas]
remove inside for-each: ConcurrentModificationException, list now [setup, loops, arrays]
after removeIf: [loops, arrays]
reversed view: [arrays, loops]
```

Two details from the documentation: in an access-ordered `LinkedHashMap`, even `get` is a structural modification,
so don't call it while iterating over the map. And fail-fast iterators throw `ConcurrentModificationException` only
on a best-effort basis, so never rely on the exception; use `Iterator.remove` or `removeIf`. Here the for-each loop
had already removed `intro` when it threw.

## Java traps

- **Recursion depth.** The recursive reversal fails on a million nodes with the default stack; the loop doesn't.
- **Comparing boxed values.** If the node holds an `Integer`, `p.val != q.val` compares references. The JLS
  guarantees the same object only for values from -128 to 127, so a palindrome check can fail on larger values.
  Use `int`, or `equals`.
- **Printing or comparing a list that loops.** `toString` or a walk to `null` never ends. Check for a cycle first
  when the input may have one.
- **Losing the head.** Return `dummy.next`, not the old `head`, after anything that may remove or move the first
  node.

## Worked example

`LinkedLists.java` solves the six problems, checks each against a brute force (an `ArrayList`, `HashSet` or
identity set) on 2,000 random lists of up to 11 values, and runs both reversals on a million nodes.

```java
import java.util.*;

public class LinkedLists {

    /** A node in a singly linked list: the shape interviewers give you. */
    static final class Node {
        int val;
        Node next;
        Node(int val, Node next) { this.val = val; this.next = next; }
    }

    // ---------- 1. Reverse: three pointers, O(n) time, O(1) space ----------
    static Node reverse(Node head) {
        Node prev = null, curr = head;
        while (curr != null) {
            Node next = curr.next;   // save the rest before rewiring
            curr.next = prev;
            prev = curr;
            curr = next;
        }
        return prev;
    }

    // Recursive version: O(n) time, but O(n) stack frames
    static Node reverseRecursive(Node head) {
        if (head == null || head.next == null) return head;
        Node newHead = reverseRecursive(head.next);
        head.next.next = head;
        head.next = null;
        return newHead;
    }

    // ---------- 2. Fast and slow pointers ----------
    // The middle node; for an even length, the second of the two middles
    static Node middle(Node head) {
        Node slow = head, fast = head;
        while (fast != null && fast.next != null) {
            slow = slow.next;
            fast = fast.next.next;
        }
        return slow;
    }

    // Floyd: the node where a cycle starts, or null. O(n) time, O(1) space
    static Node cycleStart(Node head) {
        Node slow = head, fast = head;
        while (fast != null && fast.next != null) {
            slow = slow.next;
            fast = fast.next.next;
            if (slow == fast) {               // same node, compared by reference
                Node p = head;
                while (p != slow) { p = p.next; slow = slow.next; }
                return p;
            }
        }
        return null;
    }

    // ---------- 3. Remove the k-th node from the end in one pass ----------
    static Node removeKthFromEnd(Node head, int k) {   // 1 <= k <= length
        Node dummy = new Node(0, head), lead = dummy, trail = dummy;
        for (int i = 0; i < k; i++) lead = lead.next;  // lead is k nodes ahead
        while (lead.next != null) { lead = lead.next; trail = trail.next; }
        trail.next = trail.next.next;                  // trail is just before the target
        return dummy.next;                             // the head itself may have gone
    }

    // ---------- 4. Merge two sorted lists by relinking ----------
    static Node merge(Node a, Node b) {
        Node dummy = new Node(0, null), tail = dummy;
        while (a != null && b != null) {
            if (a.val <= b.val) { tail.next = a; a = a.next; }   // <= keeps it stable
            else { tail.next = b; b = b.next; }
            tail = tail.next;
        }
        tail.next = (a != null) ? a : b;
        return dummy.next;
    }

    // ---------- 5. Reorder L0, Ln, L1, Ln-1, ... in place ----------
    static void reorder(Node head) {
        if (head == null) return;
        Node slow = head, fast = head;                 // slow stops at the first middle
        while (fast.next != null && fast.next.next != null) { slow = slow.next; fast = fast.next.next; }
        Node second = reverse(slow.next);
        slow.next = null;                              // cut, or the list loops
        Node first = head;
        while (second != null) {
            Node n1 = first.next, n2 = second.next;
            first.next = second;
            second.next = n1;
            first = n1;
            second = n2;
        }
    }

    // Palindrome: reverse the second half, compare, then restore it
    static boolean isPalindrome(Node head) {
        if (head == null) return true;
        Node slow = head, fast = head;
        while (fast.next != null && fast.next.next != null) { slow = slow.next; fast = fast.next.next; }
        Node second = reverse(slow.next);
        boolean same = true;
        for (Node p = head, q = second; q != null; p = p.next, q = q.next)
            if (p.val != q.val) { same = false; break; }
        slow.next = reverse(second);                   // leave the input as it was
        return same;
    }

    // ---------- 6. The first shared node of two lists ----------
    static Node intersection(Node a, Node b) {
        Node p = a, q = b;
        while (p != q) {                               // each walks a + b nodes at most
            p = (p == null) ? b : p.next;
            q = (q == null) ? a : q.next;
        }
        return p;                                      // null if they share nothing
    }

    // ---------- helpers ----------
    static Node of(int... values) {
        Node dummy = new Node(0, null), tail = dummy;
        for (int v : values) { tail.next = new Node(v, null); tail = tail.next; }
        return dummy.next;
    }

    static Node of(List<Integer> values) {
        return of(values.stream().mapToInt(Integer::intValue).toArray());
    }

    static List<Integer> toList(Node head) {             // only for lists without a cycle
        List<Integer> out = new ArrayList<>();
        for (Node p = head; p != null; p = p.next) out.add(p.val);
        return out;
    }

    static Node nodeAt(Node head, int index) {
        Node p = head;
        for (int i = 0; i < index; i++) p = p.next;
        return p;
    }

    public static void main(String[] args) {
        System.out.println("reverse [1, 2, 3, 4, 5]     -> " + toList(reverse(of(1, 2, 3, 4, 5))));
        System.out.println("recursive [1, 2, 3]         -> " + toList(reverseRecursive(of(1, 2, 3))));
        System.out.println("middle of [1, 2, 3, 4, 5]   -> " + middle(of(1, 2, 3, 4, 5)).val);
        System.out.println("middle of [1, 2, 3, 4]      -> " + middle(of(1, 2, 3, 4)).val);

        Node looped = of(10, 20, 30, 40, 50);
        nodeAt(looped, 4).next = nodeAt(looped, 1);     // 50 points back to 20
        System.out.println("cycle in 10..50 starts at   -> " + cycleStart(looped).val);
        System.out.println("cycle in [1, 2, 3]          -> " + cycleStart(of(1, 2, 3)));

        System.out.println("remove 2nd from end of [1, 2, 3, 4, 5] -> " + toList(removeKthFromEnd(of(1, 2, 3, 4, 5), 2)));
        System.out.println("remove 1st from end of [7]  -> " + toList(removeKthFromEnd(of(7), 1)));
        System.out.println("merge [1, 4, 6] [2, 3, 7, 8] -> " + toList(merge(of(1, 4, 6), of(2, 3, 7, 8))));

        Node r = of(1, 2, 3, 4, 5, 6);
        reorder(r);
        System.out.println("reorder [1, 2, 3, 4, 5, 6]  -> " + toList(r));
        Node pal = of(1, 2, 3, 2, 1);
        System.out.println("palindrome [1, 2, 3, 2, 1]  -> " + isPalindrome(pal) + ", list after: " + toList(pal));
        System.out.println("palindrome [1, 2, 2, 3]     -> " + isPalindrome(of(1, 2, 2, 3)));

        Node shared = of(8, 9);
        Node a = of(1, 2, 3); nodeAt(a, 2).next = shared;
        Node b = of(5);       b.next = shared;
        System.out.println("first shared node           -> " + intersection(a, b).val);

        // Random lists against brute forces that use an ArrayList or a HashSet
        Random rnd = new Random(7);
        int cases = 2_000;
        for (int t = 0; t < cases; t++) {
            int n = rnd.nextInt(12);
            List<Integer> vals = new ArrayList<>();
            for (int i = 0; i < n; i++) vals.add(rnd.nextInt(4));

            List<Integer> rev = new ArrayList<>(vals); Collections.reverse(rev);
            check(toList(reverse(of(vals))).equals(rev), "reverse");
            check(toList(reverseRecursive(of(vals))).equals(rev), "recursive reverse");
            if (n > 0) check(middle(of(vals)).val == vals.get(n / 2), "middle");

            if (n > 0) {   // cycle: brute force remembers every node it has seen
                Node h = of(vals);
                int back = rnd.nextInt(n + 1);                // n means no cycle
                if (back < n) nodeAt(h, n - 1).next = nodeAt(h, back);
                Set<Node> seen = new HashSet<>();
                Node expected = null;
                for (Node p = h; p != null; p = p.next) if (!seen.add(p)) { expected = p; break; }
                check(cycleStart(h) == expected, "cycle start");

                int k = 1 + rnd.nextInt(n);
                List<Integer> removed = new ArrayList<>(vals); removed.remove(n - k);
                check(toList(removeKthFromEnd(of(vals), k)).equals(removed), "remove k-th from end");
            }

            List<Integer> x = new ArrayList<>(vals); Collections.sort(x);
            List<Integer> y = new ArrayList<>();
            for (int i = rnd.nextInt(8); i > 0; i--) y.add(rnd.nextInt(6));
            Collections.sort(y);
            List<Integer> both = new ArrayList<>(x); both.addAll(y); Collections.sort(both);
            check(toList(merge(of(x), of(y))).equals(both), "merge");

            List<Integer> want = new ArrayList<>();
            for (int i = 0, j = n - 1; i <= j; i++, j--) { want.add(vals.get(i)); if (i != j) want.add(vals.get(j)); }
            Node ro = of(vals); reorder(ro);
            check(toList(ro).equals(want), "reorder");

            Node pl = of(vals);
            check(isPalindrome(pl) == vals.equals(rev), "palindrome");
            check(toList(pl).equals(vals), "palindrome restores the list");

            Node tail = of(y), l1 = of(vals), l2 = of(1, 2);
            if (rnd.nextBoolean()) {   // join both to the same tail
                if (l1 == null) l1 = tail; else nodeAt(l1, n - 1).next = tail;
                nodeAt(l2, 1).next = tail;
            }
            Set<Node> inA = Collections.newSetFromMap(new IdentityHashMap<>());
            for (Node p = l1; p != null; p = p.next) inA.add(p);
            Node firstShared = null;
            for (Node p = l2; p != null; p = p.next) if (inA.contains(p)) { firstShared = p; break; }
            check(intersection(l1, l2) == firstShared, "intersection");
        }
        System.out.println(cases + " random lists: every answer matches the brute force");

        // Trap: recursion depth
        int big = 1_000_000;
        int[] values = new int[big];
        for (int i = 0; i < big; i++) values[i] = i;
        try {
            reverseRecursive(of(values));
            System.out.println("recursive reverse of 1,000,000 nodes: finished");
        } catch (StackOverflowError e) {
            System.out.println("recursive reverse of 1,000,000 nodes: StackOverflowError");
        }
        System.out.println("iterative reverse of 1,000,000 nodes: head is now " + reverse(of(values)).val);
    }

    static void check(boolean ok, String what) {
        if (!ok) throw new AssertionError(what);
    }
}
```

Output on Java 25 (Java 21 prints the same):

```text
reverse [1, 2, 3, 4, 5]     -> [5, 4, 3, 2, 1]
recursive [1, 2, 3]         -> [3, 2, 1]
middle of [1, 2, 3, 4, 5]   -> 3
middle of [1, 2, 3, 4]      -> 3
cycle in 10..50 starts at   -> 20
cycle in [1, 2, 3]          -> null
remove 2nd from end of [1, 2, 3, 4, 5] -> [1, 2, 3, 5]
remove 1st from end of [7]  -> []
merge [1, 4, 6] [2, 3, 7, 8] -> [1, 2, 3, 4, 6, 7, 8]
reorder [1, 2, 3, 4, 5, 6]  -> [1, 6, 2, 5, 3, 4]
palindrome [1, 2, 3, 2, 1]  -> true, list after: [1, 2, 3, 2, 1]
palindrome [1, 2, 2, 3]     -> false
first shared node           -> 8
2000 random lists: every answer matches the brute force
recursive reverse of 1,000,000 nodes: StackOverflowError
iterative reverse of 1,000,000 nodes: head is now 999999
```

What happened:
- **Lines 1 and 2:** both reversals agree. **Lines 3 and 4:** with five nodes the middle is 3; with four nodes
  it is 3, the second of the two middles, as the loop condition promises.
- **Lines 5 and 6:** the loop that 50 makes back to 20 starts at 20, and a list without a loop gives `null`.
- **Lines 7 and 8:** removing the last node of a one-node list removes its head, which only works because of the
  dummy.
- **Line 9:** the merge reuses the nodes in order. **Line 10:** the reorder alternates both ends.
- **Lines 11 and 12:** the palindrome check left the list as it found it, and `[1, 2, 2, 3]` is not one.
- **Line 13:** the two paths first share the node holding 8.
- **Line 14:** all six solutions match their brute forces, including lists with repeated values, where comparing
  values instead of nodes would have failed.
- **Lines 15 and 16:** a million nodes overflow the stack recursively; the three-pointer loop reverses them.

## Common mistakes

- Changing `curr.next` before saving it, which loses the rest of the list.
- Returning `head` after the head was removed or moved, instead of `dummy.next`.
- Not saying which middle an even-length list returns, or using the wrong loop condition for the one you need.
- Comparing node values where node identity is meant, in cycle and intersection problems.
- Forgetting to cut the list before weaving or reattaching it, which creates a loop.
- Calling `get(i)` in a loop on a `java.util.LinkedList`, or removing elements inside a for-each loop.

## Complexity summary

| Problem | Brute force | Better | Extra space |
|---|---|---|---|
| Reverse | O(n), O(n) space | O(n) with three pointers | O(1); O(n) stack if recursive |
| Middle node | O(n), O(n) space | O(n) fast and slow | O(1) |
| Cycle and its start | O(n), O(n) set | O(n) Floyd | O(1) |
| Remove k-th from end | O(n), two passes | O(n), one pass with a gap | O(1) |
| Merge two sorted lists | O((m + n) log(m + n)) | O(m + n) | O(1) |
| Reorder, palindrome | O(n), O(n) space | O(n) middle, reverse, weave | O(1) |
| First shared node | O(m + n), O(m) set | O(m + n) switching heads | O(1) |
| LRU get and put | O(n) with a list scan | O(1) with `LinkedHashMap` or a map and a doubly linked list | O(capacity) |

## Practice and self-review

1. Reverse only positions `left` to `right` (1-based) in one pass. Which node do you need to keep before `left`?
2. Reverse every group of k nodes, leaving a last group shorter than k as it is.
3. Return the length of the loop, or 0 if there is none.
4. Build the LRU cache by hand with a `HashMap` and a doubly linked list with dummy head and tail nodes.
5. The Practice room exercise for this lesson asks you to rotate a lesson playlist to the right by k places, where
   k can be far larger than the list.

Self-review: explain in two sentences why restarting one pointer at the head finds the start of the loop.

## References

- [LinkedList (JDK 25 API): doubly linked, List and Deque, index operations traverse from the nearer end, fail-fast iterators, reversed() since 21](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/LinkedList.html)
- [LinkedHashMap (JDK 25 API): access order, LRU caches, removeEldestEntry, get as a structural modification](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/LinkedHashMap.html)
- [JEP 431: Sequenced Collections (Java 21)](https://openjdk.org/jeps/431)
- [ConcurrentModificationException (JDK 25 API)](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/ConcurrentModificationException.html)
- [JLS 25, 5.1.7: boxing conversion and the cached range](https://docs.oracle.com/javase/specs/jls/se25/html/jls-5.html#jls-5.1.7)
- [JVMS 25, 2.5.2: Java Virtual Machine stacks and StackOverflowError](https://docs.oracle.com/javase/specs/jvms/se25/html/jvms-2.html#jvms-2.5.2)
- Lists used only to choose and rank the problems: [Tech Interview Handbook: linked list](https://www.techinterviewhandbook.org/algorithms/linked-list/);
  [Tech Interview Handbook: study plan](https://www.techinterviewhandbook.org/coding-interview-study-plan/);
  [NeetCode problem list](https://github.com/neetcode-gh/leetcode);
  [GeeksforGeeks: linked list interview questions](https://www.geeksforgeeks.org/dsa/top-50-linked-list-interview-question/)
