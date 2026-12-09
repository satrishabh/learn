**Baseline:** Java 25; everything here also works on Java 21. **Prerequisites:** "Hash tables: a chained hash map by
hand, how HashMap resizes and treeifies, and hashCode in practice" in this topic.

## What you will learn

- The words for trees (root, child, leaf, height) and the four ways to visit every node.
- How a binary search tree finds, inserts and deletes keys, and why its speed depends on its height.
- Why a plain BST can turn into a list, and what a balanced tree such as `TreeMap`'s red-black tree guarantees.
- How to use `TreeMap` and `TreeSet` through `NavigableMap`: nearest keys, ranges as views, and the comparator rule that
  silently loses entries.

Where this shows up: whenever you need keys in order, or the nearest key to a value. A leaderboard, the next lesson
due after a date, the price band a number falls in, rate limits by time window. `HashMap` cannot answer those
questions; a sorted tree can, in O(log n). Interviews ask for traversals, BST validation and the difference between
`HashMap` and `TreeMap`.

## Trees and traversals

A **tree** is a set of nodes where each node has one parent, except the **root**, which has none. A **binary** tree
gives each node at most two children, `left` and `right`. A node without children is a **leaf**. The **height** is
the number of nodes on the longest path from the root down to a leaf.

There are four standard orders for visiting every node, each O(n):

- **Preorder:** the node, then its left subtree, then its right subtree. Useful for copying a tree.
- **Inorder:** left subtree, node, right subtree. In a binary search tree this visits keys in sorted order.
- **Postorder:** left, right, then the node. Useful when children must be handled first, such as freeing or sizing
  subtrees.
- **Level order:** breadth-first, one level at a time, with a queue (`ArrayDeque`).

The first three are naturally recursive and use O(height) stack. Line 1 of the worked example prints all three for one
tree, and line 2 its levels.

## Binary search trees

A **binary search tree** (BST) keeps one rule at every node: every key in the left subtree is smaller, and every key in
the right subtree is larger. To find a key, compare it with the root and go left or right, so each comparison
discards a whole subtree.

```mermaid
flowchart TD
    accTitle: Searching a binary search tree
    accDescr: The root is 50, with children 30 and 70. 30 has children 20 and 40, and 40 has a left child 35. 70 has children 60 and 80. Searching for 35 compares with 50 and goes left, compares with 30 and goes right, compares with 40 and goes left, and finds 35: four comparisons.
    N50((50)) -->|"35 < 50"| N30((30))
    N50 --- N70((70))
    N30 --- N20((20))
    N30 -->|"35 > 30"| N40((40))
    N40 -->|"35 < 40"| N35((35))
    N70 --- N60((60))
    N70 --- N80((80))
```

- **Search and insert** walk one path from the root: O(height). Line 3 finds 35 in 4 comparisons and rules out 65 in 3.
- **Delete** has three cases. A leaf is removed. A node with one child is replaced by that child. A node with two
  children is replaced by its **inorder successor**, the smallest key in its right subtree, which is then deleted
  from there. Line 4 deletes 20 (a leaf), 40 (one child) and 50 (two children, replaced by 60); the inorder output
  stays sorted.

The worked example's `Bst` inserts and searches with loops, not recursion, so a very tall tree cannot overflow the
stack.

## Height decides everything

Every BST operation is O(height), and the height depends on the order of the inserts. Line 5 inserts the keys 1 to
1,023:

- **In sorted order**, each key becomes the right child of the previous one. The tree is a linked list: height 1,023,
  and finding 1,023 takes 1,023 comparisons. Every operation is O(n).
- **In shuffled order**, the height was 26 and the same search took 8 comparisons. Shuffling avoided the worst case
  here, but nothing in a plain BST guarantees that.

A **balanced** tree keeps the height O(log n) whatever the insert order, by restructuring itself as keys are added
and removed. A red-black tree is one such design: each node also stores a colour, and inserts and deletes recolour
nodes and rotate subtrees (the JDK source has `rotateLeft` and `rotateRight`) to keep the tree balanced. You will
rarely write one: the JDK gives you one.

## TreeMap: a red-black tree

`TreeMap` is "a Red-Black tree based NavigableMap implementation" that "provides guaranteed log(n) time cost for the
containsKey, get, put and remove operations". Its JDK 25 source has the same node shape as `Bst`, plus a parent
reference and a colour. Line 6 puts the keys 1 to 1,023 into a `TreeMap` in sorted order, the worst case for `Bst`,
through a comparator that counts its calls: `get(1,023)` took 18 comparisons, not 1,023.

`TreeMap` orders keys by their natural ordering (`Comparable`) or by a `Comparator` you pass in. `TreeSet` is "a
NavigableSet implementation based on a TreeMap", with the same costs.

| | `HashMap` | `TreeMap` |
|---|---|---|
| `get`, `put`, `remove` | O(1) expected | O(log n) guaranteed |
| Iteration order | none | sorted by key |
| Nearest key, ranges | no | yes (`NavigableMap`) |
| Keys need | `equals` and `hashCode` | `compareTo` or a `Comparator` |

Use `HashMap` by default; use `TreeMap` when you need order or nearest-key queries.

## NavigableMap: nearest keys and ranges

`NavigableMap` (since Java 1.6) is "a SortedMap extended with navigation methods returning the closest matches for
given search targets". Line 7 uses a map from score to learner:

- `floorKey(k)` and `ceilingKey(k)`: the greatest key at most `k`, and the least key at least `k`.
- `lowerKey(k)` and `higherKey(k)`: the same, strictly less or strictly greater. All four return `null` when there
  is no such key.
- `headMap(k)`, `tailMap(k, inclusive)` and `subMap(...)`: ranges of keys. `descendingMap()` is the map in reverse
  order, so its first two entries are the top two scores.
- `firstEntry`, `lastEntry`, `pollFirstEntry` and `pollLastEntry` read or remove the smallest and largest.

The range methods return **views**: "the returned map is backed by this map, so changes in the returned map are
reflected in this map, and vice-versa". Line 8 clears `headMap(70)` and the low score disappears from the whole map.

Since Java 21, `TreeMap` is also a `SequencedMap` (JEP 431). Its order comes from the keys, so `putFirst` and
`putLast` throw `UnsupportedOperationException`.

## The comparator must agree with equals

A sorted map compares keys only with `compareTo` or the comparator, never with `equals`. The `TreeMap` documentation
puts it this way: two keys "deemed equal by this method are, from the standpoint of the sorted map, equal". If the
comparator treats two different keys as equal, the second one replaces the first (in a set, it is not added).

Line 9 builds a `TreeSet` of lesson names ordered by length only. `"trees"` and `"heaps"` have the same length as
`"loops"`, so they are treated as duplicates and dropped, and `contains("stack")` is `true` for a word that was never
added. The fix is a comparator that breaks ties:
`Comparator.comparingInt(String::length).thenComparing(Comparator.naturalOrder())`, which keeps all four words
(`[heaps, loops, trees, graphs]`) and answers `false` for `"stack"`. The `Comparator` documentation calls a comparator
"consistent with equals" when `compare(e1, e2) == 0` exactly when `e1.equals(e2)`.

## Common mistakes

- Using `TreeMap` where `HashMap` would do, or `HashMap` where you then sort the keys on every request.
- Writing a BST without balancing and feeding it sorted input.
- A comparator that ignores fields `equals` uses, so entries silently merge.
- Checking a BST by comparing each node only with its children (the practice exercise shows why that fails).
- Recursion on a tree that may be very tall: use a loop or an explicit stack.
- Forgetting that `headMap`, `tailMap` and `subMap` are live views of the map, not copies.

## Worked example

`Trees.java` builds a BST, prints the four traversals, searches and deletes with comparison counts, compares sorted and
shuffled inserts, counts `TreeMap` comparisons, and uses `NavigableMap` on a leaderboard.

```java
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.Deque;
import java.util.List;
import java.util.Locale;
import java.util.NavigableMap;
import java.util.Random;
import java.util.Set;
import java.util.TreeMap;
import java.util.TreeSet;

public class Trees {
    // A binary search tree of int keys: smaller keys go left, larger keys go right.
    static final class Bst {
        private static final class Node {
            final int key;
            Node left, right;

            Node(int key) { this.key = key; }
        }

        private Node root;
        long compares;                                   // key comparisons, for the example

        boolean insert(int key) {                        // O(height); iterative, so a tall tree cannot overflow the stack
            if (root == null) { root = new Node(key); return true; }
            Node n = root;
            while (true) {
                compares++;
                if (key == n.key) return false;          // no duplicates
                if (key < n.key) {
                    if (n.left == null) { n.left = new Node(key); return true; }
                    n = n.left;
                } else {
                    if (n.right == null) { n.right = new Node(key); return true; }
                    n = n.right;
                }
            }
        }

        boolean contains(int key) {                      // O(height)
            Node n = root;
            while (n != null) {
                compares++;
                if (key == n.key) return true;
                n = key < n.key ? n.left : n.right;
            }
            return false;
        }

        void delete(int key) { root = delete(root, key); }

        private Node delete(Node n, int key) {           // returns the new root of this subtree
            if (n == null) return null;
            if (key < n.key) { n.left = delete(n.left, key); return n; }
            if (key > n.key) { n.right = delete(n.right, key); return n; }
            if (n.left == null) return n.right;          // no child or one child: lift the other side
            if (n.right == null) return n.left;
            Node successor = n.right;                    // two children: the smallest key on the right
            while (successor.left != null) successor = successor.left;
            Node replacement = new Node(successor.key);
            replacement.left = n.left;
            replacement.right = delete(n.right, successor.key);
            return replacement;
        }

        int height() {                                   // nodes on the longest root-to-leaf path; iterative, level by level
            int levels = 0;
            Deque<Node> level = new ArrayDeque<>();
            if (root != null) level.add(root);
            while (!level.isEmpty()) {
                levels++;
                for (int i = level.size(); i > 0; i--) {
                    Node n = level.poll();
                    if (n.left != null) level.add(n.left);
                    if (n.right != null) level.add(n.right);
                }
            }
            return levels;
        }

        List<Integer> preorder() { List<Integer> out = new ArrayList<>(); pre(root, out); return out; }
        List<Integer> inorder() { List<Integer> out = new ArrayList<>(); in(root, out); return out; }
        List<Integer> postorder() { List<Integer> out = new ArrayList<>(); post(root, out); return out; }

        private void pre(Node n, List<Integer> out) { if (n == null) return; out.add(n.key); pre(n.left, out); pre(n.right, out); }
        private void in(Node n, List<Integer> out) { if (n == null) return; in(n.left, out); out.add(n.key); in(n.right, out); }
        private void post(Node n, List<Integer> out) { if (n == null) return; post(n.left, out); post(n.right, out); out.add(n.key); }

        List<List<Integer>> levels() {                   // breadth-first, one list per level
            List<List<Integer>> out = new ArrayList<>();
            Deque<Node> level = new ArrayDeque<>();
            if (root != null) level.add(root);
            while (!level.isEmpty()) {
                List<Integer> keys = new ArrayList<>();
                for (int i = level.size(); i > 0; i--) {
                    Node n = level.poll();
                    keys.add(n.key);
                    if (n.left != null) level.add(n.left);
                    if (n.right != null) level.add(n.right);
                }
                out.add(keys);
            }
            return out;
        }
    }

    public static void main(String[] args) {
        Bst tree = new Bst();
        for (int k : new int[] {50, 30, 70, 20, 40, 60, 80, 35}) tree.insert(k);
        System.out.println("1 preorder " + tree.preorder() + ", inorder " + tree.inorder() + ", postorder " + tree.postorder());
        System.out.println("2 levels " + tree.levels() + ", height " + tree.height());
        tree.compares = 0;
        boolean has35 = tree.contains(35);
        long c35 = tree.compares;
        tree.compares = 0;
        boolean has65 = tree.contains(65);
        System.out.println("3 contains(35) " + has35 + " after " + c35 + " compares, contains(65) " + has65 + " after " + tree.compares);
        tree.delete(20);                                 // a leaf
        tree.delete(40);                                 // one child (35)
        tree.delete(50);                                 // two children: replaced by its successor, 60
        System.out.println("4 after deleting 20, 40 and 50: levels " + tree.levels() + ", inorder " + tree.inorder());

        List<Integer> keys = new ArrayList<>();
        for (int i = 1; i <= 1_023; i++) keys.add(i);
        Bst sorted = new Bst(), shuffled = new Bst();
        for (int k : keys) sorted.insert(k);
        Collections.shuffle(keys, new Random(7));
        for (int k : keys) shuffled.insert(k);
        sorted.compares = 0;
        shuffled.compares = 0;
        sorted.contains(1_023);
        shuffled.contains(1_023);
        System.out.printf(Locale.ROOT, "5 1,023 keys: inserted in order, height %,d and %,d compares to find 1,023; shuffled, height %d and %d%n",
                sorted.height(), sorted.compares, shuffled.height(), shuffled.compares);

        long[] treeMapCompares = {0};
        TreeMap<Integer, String> balanced = new TreeMap<>((a, b) -> { treeMapCompares[0]++; return Integer.compare(a, b); });
        for (int i = 1; i <= 1_023; i++) balanced.put(i, "lesson-" + i);   // in order, the worst case for a plain BST
        treeMapCompares[0] = 0;
        balanced.get(1_023);
        System.out.println("6 TreeMap, 1,023 keys put in order: get(1,023) took " + treeMapCompares[0] + " compares");

        NavigableMap<Integer, String> board = new TreeMap<>();   // score -> learner
        board.put(72, "asha");
        board.put(88, "ben");
        board.put(65, "chen");
        board.put(91, "dev");
        board.put(80, "esi");
        System.out.println("7 floorKey(85) " + board.floorKey(85) + ", ceilingKey(85) " + board.ceilingKey(85)
                + ", lowerKey(80) " + board.lowerKey(80) + ", higherKey(91) " + board.higherKey(91)
                + ", headMap(80) " + board.headMap(80) + ", tailMap(80) " + board.tailMap(80, true)
                + ", top two " + board.descendingMap().entrySet().stream().limit(2).toList());
        board.headMap(70).clear();                       // a view: clearing it removes from the map
        System.out.println("8 after headMap(70).clear(): " + board + ", firstEntry " + board.firstEntry()
                + ", pollLastEntry " + board.pollLastEntry() + ", left " + board);

        Set<String> byLength = new TreeSet<>(Comparator.comparingInt(String::length));
        byLength.addAll(List.of("loops", "trees", "graphs", "heaps"));
        System.out.println("9 TreeSet ordered by length only: " + byLength + ", contains(\"stack\") " + byLength.contains("stack"));
    }
}
```

Output (JDK 25; the same on JDK 21):

```text
1 preorder [50, 30, 20, 40, 35, 70, 60, 80], inorder [20, 30, 35, 40, 50, 60, 70, 80], postorder [20, 35, 40, 30, 60, 80, 70, 50]
2 levels [[50], [30, 70], [20, 40, 60, 80], [35]], height 4
3 contains(35) true after 4 compares, contains(65) false after 3
4 after deleting 20, 40 and 50: levels [[60], [30, 70], [35, 80]], inorder [30, 35, 60, 70, 80]
5 1,023 keys: inserted in order, height 1,023 and 1,023 compares to find 1,023; shuffled, height 26 and 8
6 TreeMap, 1,023 keys put in order: get(1,023) took 18 compares
7 floorKey(85) 80, ceilingKey(85) 88, lowerKey(80) 72, higherKey(91) null, headMap(80) {65=chen, 72=asha}, tailMap(80) {80=esi, 88=ben, 91=dev}, top two [91=dev, 88=ben]
8 after headMap(70).clear(): {72=asha, 80=esi, 88=ben, 91=dev}, firstEntry 72=asha, pollLastEntry 91=dev, left {72=asha, 80=esi, 88=ben}
9 TreeSet ordered by length only: [loops, graphs], contains("stack") true
```

What to notice:

- **Lines 1 and 2:** the inorder list is sorted; that is the BST rule seen from outside.
- **Line 3:** a search compares once per level it visits.
- **Line 4:** after three kinds of delete, 60 is the new root and the inorder list is still sorted.
- **Line 5:** sorted inserts made a height of 1,023; shuffled inserts made 26.
- **Line 6:** the red-black tree needed 18 comparisons for the same sorted inserts.
- **Lines 7 and 8:** nearest-key and range queries, and a view that changes the map.
- **Line 9:** a comparator that only looks at length treats different words as the same key.

## Practice and self-review

1. Add `min()`, `max()` and `floor(int key)` to `Bst`, each O(height).
2. Write the inorder traversal without recursion, using an `ArrayDeque` as a stack.
3. Use a `TreeMap<LocalDate, String>` of lesson due dates to find the next lesson due on or after a given date, and all
   lessons due in a given week.
4. The Practice room exercise for this lesson asks you to check whether a binary tree is a valid BST, including the
   case that a parent-and-child check misses.

Self-review: why does a `TreeMap` need 18 comparisons for a key that a plain BST of the same sorted inserts needs
1,023 for?

## References

- [TreeMap (JDK 25 API): red-black tree, guaranteed log(n) operations, consistent with equals, putFirst throws](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/TreeMap.html)
- [TreeMap.java in JDK 25 (Entry with left, right, parent and color)](https://github.com/openjdk/jdk/blob/jdk-25-ga/src/java.base/share/classes/java/util/TreeMap.java)
- [NavigableMap (JDK 25 API, since 1.6): navigation methods and views](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/NavigableMap.html)
- [TreeSet (JDK 25 API): a NavigableSet based on a TreeMap](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/TreeSet.html)
- [Comparator (JDK 25 API): consistent with equals, thenComparing](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/Comparator.html)
- [JEP 431: Sequenced Collections (Java 21)](https://openjdk.org/jeps/431)
