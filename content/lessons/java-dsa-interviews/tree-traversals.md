**Baseline:** Java 25; everything here also works on Java 21. **Prerequisites:** "Linked lists: reversal, fast and
slow pointers, merging and the LRU cache" in this topic.

## What you will learn

- The two ways to walk a binary tree: **depth first** (recursion, or a stack) and **breadth first** (a queue, one
  level at a time), and the cost of each in time and in memory.
- Six groups of problems, each with its brute force where there is one, the better solution and both costs:
  - the depth of a tree
  - inverting a tree, and comparing trees: the same tree, a mirror image, a subtree
  - the diameter, the balance check and the largest path sum: **return one value, track another**
  - level by level: level order, the right side view and the zigzag order
  - whether a root-to-leaf path adds up to a target
  - in-order and pre-order traversal without recursion
- The Java traps: recursion depth on a tree that is really a list, `ArrayDeque` refusing `null`, and adding to
  `Integer.MIN_VALUE`.

This is the first of three tree lessons. Binary search trees and the lowest common ancestor come next, then
serialising a tree and building one from its traversals.

**How the problems were chosen.** We read the Tech Interview Handbook's tree page and study plan, the tree group
of the NeetCode problem list (part of it from a summary of the file), and GeeksforGeeks' top tree and top binary
search tree problem lists. The USACO Guide page we tried did not exist.

- The depth of a tree and inverting a tree were on four of the five pages.
- The same tree, a subtree, the diameter, the balance check, level order, the right side view and a root-to-leaf
  path sum were on three.
- The largest path sum, a symmetric tree, the zigzag order and the iterative traversals were on two. The Tech
  Interview Handbook adds that interviewers ask for the iterative traversals once you have written the recursive ones.

The problems below are written for this site. Counting the nodes that are at least as large as everything above
them is this lesson's practice exercise.

## The node and the two walks

```java
static final class Node {
    int val;
    Node left, right;
    Node(int val) { this.val = val; }
}
```

The worked example builds trees from a level-order list with `null` for a missing child, so `[8, 4, 12, null, null,
10, 14]` is this tree:

```mermaid
flowchart TD
  A["8"] --> B["4"]
  A --> C["12"]
  C --> D["10"]
  C --> E["14"]
```

- **Pre-order** visits a node, then its left and right subtrees: 8, 4, 12, 10, 14.
- **In-order** visits the left subtree, the node, then the right: 4, 8, 10, 12, 14.
- **Post-order** visits both subtrees before the node: 4, 10, 14, 12, 8. Use it when a node needs answers from its
  children, as heights do.
- **Level order** (breadth first) visits by depth: 8, then 4 and 12, then 10 and 14.

Every recursive walk visits each node once: O(n) time. Its memory is the depth of the recursion, O(h) for a tree of
height h. That is O(log n) for a balanced tree but O(n) for a tree where every node has one child. A breadth-first
walk holds one level in its queue, up to O(n) for the widest level.

## Problem 1: the depth of a tree

**Problem.** A course is a tree of modules. Return the number of nodes on the longest path from the root down to a
leaf.

**Depth first:** the empty tree has depth 0, and any other tree has `1 + max(depth(left), depth(right))`. O(n) time,
O(h) stack.

**Breadth first:** count the levels. O(n) time, and the queue holds at most one level. On a tree shaped like a list
the recursion is n frames deep, and the worked example shows that overflowing the stack at 100,000 nodes, while the
level count doesn't.

Start every tree recursion by asking what the empty tree should return. It is usually the whole base case.

## Problem 2: invert, and compare two trees

**Invert.** Swap the left and right child of every node. Recurse into both, then swap. O(n) time, O(h) stack. The
worked example checks it two ways: inverting twice gives the original, and the in-order sequence comes out reversed.

**The same tree.** Two trees are the same if both are empty, or both roots hold the same value and both pairs of
subtrees are the same. One line handles the empty cases: `if (a == null || b == null) return a == b;`. O(min(m, n))
time, since it stops at the first difference.

**A mirror image (symmetric tree).** The same recursion with the pairs crossed: compare `a.left` with `b.right` and
`a.right` with `b.left`. A tree is symmetric if its left subtree mirrors its right.

**A subtree.** Is `s` the same as the subtree rooted at some node of `t`? Try `same` at every node of `t`: O(m·n) in
the worst case for m and n nodes. **Likely follow-up:** serialise both trees with markers for empty children and
check whether one string contains the other; the separators and markers stop a node holding 2 from matching inside 12, and a leaf from matching a node with
children.

## Problem 3: return one value, track another

**The diameter.** The number of edges on the longest path between any two nodes. That path bends at one node, and
its length there is `height(left) + height(right)`.

- **Brute force:** compute both heights at every node: O(n²) on a tree shaped like a list.
- **Better:** one post-order walk. Each call **returns** its height to its parent and **records** the best bend
  seen so far. O(n) time, O(h) stack.

**The balance check.** A tree is balanced if, at every node, the two subtree heights differ by at most one. The
naive check recomputes heights at every node: O(n²) on a list-shaped tree. The better one returns the height, or -1
as soon as any subtree is unbalanced, so each node is visited once: O(n).

**The largest path sum.** A path is any sequence of connected nodes, at least one, and values may be negative.
Each call returns the best sum of a path that starts at the node and goes down **one** side, because a parent can
extend only one side. At the node it also records the path that bends there: `val + left + right`, where a side
that would lower the sum counts as 0. O(n) time.

**Likely follow-up:** "Where is the answer kept?" A field shared by calls must be reset before each run. A one-element
array or a small result object avoids shared state. The worked example uses a field for the diameter,
reset on each call, and a one-element array for the path sum.

## Problem 4: level by level

**Level order.** Put the root in a queue. While the queue isn't empty, read its size first: that many nodes make up
the current level. Remove each, record it, and add its children. O(n) time; the queue holds at most one level plus
the next.

- **Right side view:** the last node of each level.
- **Zigzag order:** reverse every second level. `Collections.reverse` runs in linear time, so the total stays O(n).
  Adding to the front of an `ArrayDeque` instead avoids the reversal.

**Brute force for checking:** a depth-first walk that passes the depth down and appends each value to the list for
its depth gives the same levels. The worked example compares the two on 2,000 random trees.

## Problem 5: a root-to-leaf path with a given total

**Problem.** Lessons in a course tree carry minutes. Is there a path from the root down to a **leaf** whose minutes
add up exactly to a target?

Subtract the node's value from the target on the way down, and check for zero only at a leaf: a node with no
children. Checking at a node with one child gives a wrong "yes": in `[4, 1]`, the root alone adds up to 4 but isn't
a leaf. O(n) time, O(h) stack. Carry the remaining total in a `long` when values can be large.

## Problem 6: traversals without recursion

**In-order with a stack.** Push nodes while going left. When you can't go further, pop a node, record it, and move
to its right child. **Pre-order:** pop a node, record it, then push its right child before its left, so the left
comes out first. Both are O(n) time and O(h) stack, but the stack lives on the heap, so a list-shaped tree no longer
overflows the thread's stack.

`ArrayDeque` is the class for that stack and for the breadth-first queue, but its documentation says null elements
are prohibited, and `offer(null)` throws `NullPointerException`. Check a child for `null` before adding it.

## Java traps

- **Recursion depth.** A tree with 100,000 nodes in a line overflows the default stack recursively. Use a loop with
  an explicit stack or queue when the input can be that deep, or say that you assume a balanced tree.
- **Null children in an `ArrayDeque`.** `offer(null)` throws. `LinkedList` accepts null, which hides the bug instead
  of fixing it.
- **`Integer.MIN_VALUE` as minus infinity.** Adding a negative value to it wraps around to a large positive number.
  Compare with it, but don't add to it, or use `long`.
- **Shared fields between calls.** A field like `best` keeps the previous answer if you forget to reset it.

## Worked example

`TreeTraversals.java` solves every problem above, checks each against a brute force on 2,000 random trees of up to
15 nodes, and shows the three traps. The brute forces walk every pair of nodes for the diameter and the largest
path sum, recompute heights for the balance check, and list every root-to-leaf sum.

```java
import java.util.*;

public class TreeTraversals {

    /** A binary tree node: the shape interviewers give you. */
    static final class Node {
        int val;
        Node left, right;
        Node(int val) { this.val = val; }
    }

    // ---------- 1. Depth: the base case is the empty tree ----------
    static int depth(Node n) {
        if (n == null) return 0;
        return 1 + Math.max(depth(n.left), depth(n.right));
    }

    // ---------- 2. Compare and change shapes ----------
    static Node invert(Node n) {
        if (n == null) return null;
        Node l = invert(n.left);
        n.left = invert(n.right);
        n.right = l;
        return n;
    }

    static boolean same(Node a, Node b) {
        if (a == null || b == null) return a == b;
        return a.val == b.val && same(a.left, b.left) && same(a.right, b.right);
    }

    static boolean mirror(Node a, Node b) {          // symmetric: mirror(root.left, root.right)
        if (a == null || b == null) return a == b;
        return a.val == b.val && mirror(a.left, b.right) && mirror(a.right, b.left);
    }

    static boolean isSubtree(Node t, Node s) {      // O(m * n) worst case
        if (t == null) return s == null;
        return same(t, s) || isSubtree(t.left, s) || isSubtree(t.right, s);
    }

    // ---------- 3. Return one value, track another ----------
    static int best;

    static int diameter(Node root) {                 // edges on the longest path
        best = 0;
        heightForDiameter(root);
        return best;
    }
    static int heightForDiameter(Node n) {
        if (n == null) return 0;
        int l = heightForDiameter(n.left), r = heightForDiameter(n.right);
        best = Math.max(best, l + r);                // the path that bends at n
        return 1 + Math.max(l, r);
    }

    static boolean balanced(Node root) { return checkedHeight(root) != -1; }
    static int checkedHeight(Node n) {              // -1 means "not balanced below here"
        if (n == null) return 0;
        int l = checkedHeight(n.left);
        if (l == -1) return -1;
        int r = checkedHeight(n.right);
        if (r == -1 || Math.abs(l - r) > 1) return -1;
        return 1 + Math.max(l, r);
    }

    static long maxPathSum(Node root) {             // any path of at least one node
        long[] bestSum = { Long.MIN_VALUE };
        gain(root, bestSum);
        return bestSum[0];
    }
    static long gain(Node n, long[] bestSum) {
        if (n == null) return 0;
        long l = Math.max(0, gain(n.left, bestSum));   // drop a branch that only loses
        long r = Math.max(0, gain(n.right, bestSum));
        bestSum[0] = Math.max(bestSum[0], n.val + l + r);
        return n.val + Math.max(l, r);              // a parent can use one side only
    }

    // ---------- 4. Breadth first: one level at a time ----------
    static List<List<Integer>> levels(Node root) {
        List<List<Integer>> out = new ArrayList<>();
        if (root == null) return out;
        Deque<Node> queue = new ArrayDeque<>();     // ArrayDeque rejects null: check before offer
        queue.offer(root);
        while (!queue.isEmpty()) {
            int size = queue.size();                // the nodes of this level
            List<Integer> level = new ArrayList<>(size);
            for (int i = 0; i < size; i++) {
                Node n = queue.poll();
                level.add(n.val);
                if (n.left != null) queue.offer(n.left);
                if (n.right != null) queue.offer(n.right);
            }
            out.add(level);
        }
        return out;
    }

    static List<Integer> rightView(Node root) {
        List<Integer> view = new ArrayList<>();
        for (List<Integer> level : levels(root)) view.add(level.getLast());
        return view;
    }

    static List<List<Integer>> zigzag(Node root) {
        List<List<Integer>> out = levels(root);
        for (int i = 1; i < out.size(); i += 2) Collections.reverse(out.get(i));
        return out;
    }

    // ---------- 5. Root-to-leaf paths ----------
    static boolean hasPathSum(Node n, long target) {
        if (n == null) return false;
        long rest = target - n.val;
        if (n.left == null && n.right == null) return rest == 0;   // a leaf, not just any node
        return hasPathSum(n.left, rest) || hasPathSum(n.right, rest);
    }

    // ---------- 6. Iterative traversals with an explicit stack ----------
    static List<Integer> inorderIterative(Node root) {
        List<Integer> out = new ArrayList<>();
        Deque<Node> stack = new ArrayDeque<>();
        Node curr = root;
        while (curr != null || !stack.isEmpty()) {
            while (curr != null) { stack.push(curr); curr = curr.left; }  // go left as far as possible
            curr = stack.pop();
            out.add(curr.val);
            curr = curr.right;
        }
        return out;
    }

    static List<Integer> preorderIterative(Node root) {
        List<Integer> out = new ArrayList<>();
        if (root == null) return out;
        Deque<Node> stack = new ArrayDeque<>();
        stack.push(root);
        while (!stack.isEmpty()) {
            Node n = stack.pop();
            out.add(n.val);
            if (n.right != null) stack.push(n.right);  // right first, so left comes out first
            if (n.left != null) stack.push(n.left);
        }
        return out;
    }

    static int depthIterative(Node root) { return levels(root).size(); }

    // ---------- helpers and brute forces ----------
    /** Builds a tree from level order, with null for a missing child. */
    static Node build(Integer... values) {
        if (values.length == 0 || values[0] == null) return null;
        Node root = new Node(values[0]);
        Deque<Node> queue = new ArrayDeque<>();
        queue.offer(root);
        int i = 1;
        while (i < values.length) {
            Node n = queue.poll();
            if (values[i] != null) { n.left = new Node(values[i]); queue.offer(n.left); }
            i++;
            if (i < values.length && values[i] != null) { n.right = new Node(values[i]); queue.offer(n.right); }
            i++;
        }
        return root;
    }

    static void inorder(Node n, List<Integer> out) { if (n != null) { inorder(n.left, out); out.add(n.val); inorder(n.right, out); } }
    static void preorder(Node n, List<Integer> out) { if (n != null) { out.add(n.val); preorder(n.left, out); preorder(n.right, out); } }
    static String key(Node n) { return n == null ? "#" : "(" + n.val + "," + key(n.left) + "," + key(n.right) + ")"; }
    static Node copy(Node n) { if (n == null) return null; Node c = new Node(n.val); c.left = copy(n.left); c.right = copy(n.right); return c; }

    static Node randomTree(Random rnd, int n) {     // insert n nodes at random free spots
        if (n == 0) return null;
        Node root = new Node(rnd.nextInt(15) - 5);
        List<Node> nodes = new ArrayList<>(List.of(root));
        for (int i = 1; i < n; i++) {
            while (true) {
                Node p = nodes.get(rnd.nextInt(nodes.size()));
                Node c = new Node(rnd.nextInt(15) - 5);
                if (rnd.nextBoolean() && p.left == null) { p.left = c; nodes.add(c); break; }
                if (p.right == null) { p.right = c; nodes.add(c); break; }
            }
        }
        return root;
    }

    // Brute force for diameter and path sums: every pair of nodes, through parent links
    static void collect(Node n, Node parent, Map<Node, Node> parents, List<Node> all) {
        if (n == null) return;
        parents.put(n, parent); all.add(n);
        collect(n.left, n, parents, all); collect(n.right, n, parents, all);
    }
    static List<Node> pathBetween(Node u, Node v, Map<Node, Node> parents) {
        List<Node> up = new ArrayList<>();
        for (Node p = u; p != null; p = parents.get(p)) up.add(p);
        List<Node> fromV = new ArrayList<>();
        Node meet = v;
        while (!up.contains(meet)) { fromV.add(meet); meet = parents.get(meet); }
        List<Node> path = new ArrayList<>(up.subList(0, up.indexOf(meet) + 1));
        Collections.reverse(fromV);
        path.addAll(fromV);
        return path;
    }
    static int heightNaive(Node n) { return n == null ? 0 : 1 + Math.max(heightNaive(n.left), heightNaive(n.right)); }
    static boolean balancedNaive(Node n) {          // O(n^2): heights recomputed at every node
        return n == null || (Math.abs(heightNaive(n.left) - heightNaive(n.right)) <= 1 && balancedNaive(n.left) && balancedNaive(n.right));
    }
    static void rootToLeafSums(Node n, long sum, Set<Long> out) {
        if (n == null) return;
        sum += n.val;
        if (n.left == null && n.right == null) out.add(sum);
        rootToLeafSums(n.left, sum, out); rootToLeafSums(n.right, sum, out);
    }
    static void levelsByDfs(Node n, int d, List<List<Integer>> out) {
        if (n == null) return;
        if (out.size() == d) out.add(new ArrayList<>());
        out.get(d).add(n.val);
        levelsByDfs(n.left, d + 1, out); levelsByDfs(n.right, d + 1, out);
    }

    public static void main(String[] args) {
        Node t = build(8, 4, 12, null, null, 10, 14);
        System.out.println("depth                 -> " + depth(t));
        System.out.println("levels                -> " + levels(t));
        System.out.println("zigzag                -> " + zigzag(t));
        System.out.println("right side view       -> " + rightView(t));
        System.out.println("inorder, preorder     -> " + inorderIterative(t) + " " + preorderIterative(t));
        System.out.println("diameter (edges)      -> " + diameter(build(6, 3, 9, 1, 4, null, null, 0)));
        System.out.println("balanced              -> " + balanced(t) + ", " + balanced(build(5, 3, null, 1)));
        System.out.println("max path sum          -> " + maxPathSum(build(-8, 6, 15, null, null, 11, 4)) + ", " + maxPathSum(build(-6)));
        System.out.println("symmetric             -> " + mirror(build(7, 2, 2, 5, 9, 9, 5).left, build(7, 2, 2, 5, 9, 9, 5).right)
                + ", " + mirror(build(7, 2, 2, null, 5, null, 5).left, build(7, 2, 2, null, 5, null, 5).right));
        System.out.println("subtree               -> " + isSubtree(build(10, 6, 12, 3, 8), build(6, 3, 8))
                + ", " + isSubtree(build(10, 6, 12, 3, 8, null, null, 1), build(6, 3, 8)));
        System.out.println("path sum 19           -> " + hasPathSum(build(6, 2, 9, 1, null, 4, 7, 5, 3), 19)
                + ", sum 4 on [4, 1] -> " + hasPathSum(build(4, 1), 4));
        System.out.println("invert                -> " + levels(invert(build(5, 3, 8, 2, 4, 7, 9))));

        Random rnd = new Random(11);
        int cases = 2_000;
        for (int c = 0; c < cases; c++) {
            Node r = randomTree(rnd, rnd.nextInt(16));
            Map<Node, Node> parents = new HashMap<>();
            List<Node> all = new ArrayList<>();
            collect(r, null, parents, all);

            List<List<Integer>> byDfs = new ArrayList<>();
            levelsByDfs(r, 0, byDfs);
            check(levels(r).equals(byDfs), "levels");
            check(depth(r) == byDfs.size() && depthIterative(r) == byDfs.size(), "depth");

            List<Integer> in = new ArrayList<>(), pre = new ArrayList<>();
            inorder(r, in); preorder(r, pre);
            check(inorderIterative(r).equals(in) && preorderIterative(r).equals(pre), "iterative traversals");

            int bestEdges = 0; long bestSum = Long.MIN_VALUE;
            for (Node u : all) for (Node v : all) {
                List<Node> path = pathBetween(u, v, parents);
                bestEdges = Math.max(bestEdges, path.size() - 1);
                long s = 0; for (Node p : path) s += p.val;
                bestSum = Math.max(bestSum, s);
            }
            check(diameter(r) == bestEdges, "diameter");
            if (r != null) check(maxPathSum(r) == bestSum, "max path sum");
            check(balanced(r) == balancedNaive(r), "balanced");

            Set<Long> sums = new HashSet<>();
            rootToLeafSums(r, 0, sums);
            long target = rnd.nextInt(30) - 10;
            check(hasPathSum(r, target) == sums.contains(target), "path sum");

            Node cp = copy(r);
            check(same(r, cp) && key(r).equals(key(cp)), "same");
            Node inv = invert(copy(r));
            List<Integer> invIn = new ArrayList<>(); inorder(inv, invIn);
            List<Integer> rev = new ArrayList<>(in); Collections.reverse(rev);
            check(invIn.equals(rev) && same(invert(inv), r), "invert");
            check(r == null || mirror(r.left, r.right) == key(r.left).equals(key(invert(copy(r.right)))), "symmetric");

            Node pick = all.isEmpty() ? null : all.get(rnd.nextInt(all.size()));
            Node probe = rnd.nextBoolean() ? copy(pick) : randomTree(rnd, rnd.nextInt(3));
            boolean expected = probe == null;
            for (Node u : all) if (key(u).equals(key(probe))) expected = true;
            check(isSubtree(r, probe) == expected, "subtree");
        }
        System.out.println(cases + " random trees: every answer matches the brute force");

        // Trap 1: recursion depth on a tree that is really a list
        Node skewed = new Node(0), tail = skewed;
        for (int i = 1; i < 100_000; i++) { tail.right = new Node(i); tail = tail.right; }
        try {
            System.out.println("recursive depth of a 100,000-node chain: " + depth(skewed));
        } catch (StackOverflowError e) {
            System.out.println("recursive depth of a 100,000-node chain: StackOverflowError");
        }
        System.out.println("iterative depth of the same chain: " + depthIterative(skewed));

        // Trap 2: ArrayDeque does not take null children
        try {
            new ArrayDeque<Node>().offer(null);
        } catch (NullPointerException e) {
            System.out.println("ArrayDeque.offer(null): NullPointerException");
        }

        // Trap 3: a "minus infinity" int wraps when you add to it
        int noChild = Integer.MIN_VALUE;
        System.out.println("Integer.MIN_VALUE + (-3) = " + (noChild + (-3)));
    }

    static void check(boolean ok, String what) { if (!ok) throw new AssertionError(what); }
}
```

Output on Java 25 (Java 21 prints the same):

```text
depth                 -> 3
levels                -> [[8], [4, 12], [10, 14]]
zigzag                -> [[8], [12, 4], [10, 14]]
right side view       -> [8, 12, 14]
inorder, preorder     -> [4, 8, 10, 12, 14] [8, 4, 12, 10, 14]
diameter (edges)      -> 4
balanced              -> true, false
max path sum          -> 30, -6
symmetric             -> true, false
subtree               -> true, false
path sum 19           -> true, sum 4 on [4, 1] -> false
invert                -> [[5], [8, 3], [9, 7, 4, 2]]
2000 random trees: every answer matches the brute force
recursive depth of a 100,000-node chain: StackOverflowError
iterative depth of the same chain: 100000
ArrayDeque.offer(null): NullPointerException
Integer.MIN_VALUE + (-3) = 2147483645
```

What happened:
- **Lines 1 to 5:** the tree from the diagram: depth 3, three levels, the zigzag reverses the middle one, the right
  side view is 8, 12, 14, and the iterative traversals give the orders listed above.
- **Line 6:** the longest path, 0, 1, 3, 6, 9, has four edges.
- **Line 7:** the second tree has a chain of three nodes on one side and nothing on the other.
- **Line 8:** the best path is 11, 15, 4, which leaves out the negative root. A single node, -6, is a path too.
- **Lines 9 to 12:** the mirror and subtree checks, a path of 6, 9, 4 adding up to 19, the root of `[4, 1]` that adds
  up to 4 but isn't a leaf, and the inverted tree level by level.
- **Line 13:** every solution matches its brute force on 2,000 random trees, with negative values and repeats.
- **Lines 14 to 17:** the three traps from real runs.

## Common mistakes

- No base case for the empty tree, or a base case that returns the wrong value for it.
- Reading the queue's size inside the loop instead of once per level, which mixes levels.
- Checking a path total at a node with one child instead of at a leaf.
- In the largest path sum, returning `val + left + right` to the parent: a path can't use both sides and continue
  upwards.
- Recomputing heights at every node, which turns an O(n) answer into O(n²).
- Assuming a balanced tree without saying so, then recursing on a tree shaped like a list.

## Complexity summary

| Problem | Brute force | Better | Extra space |
|---|---|---|---|
| Depth | | O(n) | O(h) recursive; one level for breadth first |
| Invert | | O(n) | O(h) |
| Same tree, mirror | | O(min(m, n)) | O(h) |
| Subtree | | O(m·n) trying every node | O(h) |
| Diameter | O(n²) heights at every node | O(n) one post-order walk | O(h) |
| Balance check | O(n²) | O(n) with -1 for unbalanced | O(h) |
| Largest path sum | O(n³) every pair, for checking | O(n) | O(h) |
| Level order, right view, zigzag | | O(n) | O(w), w the widest level |
| Root-to-leaf total | | O(n) | O(h) |
| Iterative in-order, pre-order | | O(n) | O(h) on the heap |

h is the height: about log₂ n for a balanced tree and n for a tree shaped like a list.

## Practice and self-review

1. Return the average of each level, as a `double`, without overflowing on large values.
2. Return the leftmost value of the deepest level, with one breadth-first walk.
3. Write the post-order traversal without recursion. (One way: a pre-order that pushes left before right gives
   node, right, left; reverse it.)
4. The Practice room exercise for this lesson asks you to count the nodes whose value is at least every value above
   them on the path from the root.

Self-review: explain in two sentences why the largest path sum returns one side to the parent but records both
sides at the node.

## References

- [ArrayDeque (JDK 25 API): null elements are prohibited; offer throws NullPointerException for null](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/ArrayDeque.html)
- [Collections.reverse (JDK 25 API): runs in linear time](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/Collections.html#reverse(java.util.List))
- [List.getLast (JDK 25 API): since 21](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/List.html#getLast())
- [JEP 431: Sequenced Collections (Java 21)](https://openjdk.org/jeps/431)
- [JLS 25, 15.18.2: integer addition overflow keeps the low-order bits](https://docs.oracle.com/javase/specs/jls/se25/html/jls-15.html#jls-15.18.2)
- [JVMS 25, 2.5.2: Java Virtual Machine stacks and StackOverflowError](https://docs.oracle.com/javase/specs/jvms/se25/html/jvms-2.html#jvms-2.5.2)
- Lists used only to choose and rank the problems: [Tech Interview Handbook: tree](https://www.techinterviewhandbook.org/algorithms/tree/);
  [Tech Interview Handbook: study plan](https://www.techinterviewhandbook.org/coding-interview-study-plan/);
  [NeetCode problem list](https://github.com/neetcode-gh/leetcode);
  [GeeksforGeeks: top 50 tree problems](https://www.geeksforgeeks.org/dsa/top-50-tree-coding-problems-for-interviews/);
  [GeeksforGeeks: top 50 binary search tree problems](https://www.geeksforgeeks.org/dsa/top-50-binary-search-tree-coding-problems-for-interviews/)
