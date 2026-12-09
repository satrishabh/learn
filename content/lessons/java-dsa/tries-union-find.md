**Baseline:** Java 25; everything here also works on Java 21. **Prerequisites:** "Dynamic programming: memoisation,
tabulation, and classic problems from the knapsack to edit distance" in this topic.

## What you will learn

- What a trie is, how insert, lookup and prefix search work, and what they cost.
- How a sorted `TreeSet` answers the same prefix queries without a custom structure.
- Union-find (disjoint sets): `find` and `union`, and why union by size and path halving matter (49,995,000
  steps against 9,999 on the same input).
- Where each one shows up: autocomplete and word games for tries; grouping, connectivity and cycle checks for
  union-find.

The JDK has no trie and no union-find class, so both are written by hand when needed, and both are common in coding
interviews.

## Tries: one node per prefix

A trie stores a set of words as a tree of characters. Each node is one prefix; a child adds one more character. A
flag marks the nodes where a word ends, because a prefix like `heap` can be a word and also lead on to `heaps`.

```mermaid
flowchart TB
  root(("root")) --> h["h"]
  root --> t["t"]
  h --> ha["ha"] --> has["has"] --> hash["hash (word)"]
  h --> he["he"] --> hea["hea"] --> heap["heap (word)"] --> heaps["heaps (word)"]
  t --> tr["tr"]
  tr --> tre["tre"] --> tree["tree (word)"] --> trees["trees (word)"]
  tr --> tri["tri"] --> trie["trie (word)"]
```

```java
void insert(String w) {
    Node n = root;
    for (char c : w.toCharArray()) {
        Node next = n.children.get(c);
        if (next == null) { next = new Node(); n.children.put(c, next); nodes++; }
        n = next;
    }
    n.word = true;
}
```

- **Insert, contains and startsWith** each walk one node per character, so they cost O(L) for a word of length L,
  whatever the number of words stored. `contains` needs the end-of-word flag: `tre` is a prefix in line 1 but not a
  word.
- **Autocomplete** walks to the prefix's node and collects every word below it with a depth-first search (line 2). With
  children in a `TreeMap`, the words come out in alphabetical order.
- **Space:** one node per distinct prefix. Nine words with 43 letters need 26 nodes, counting the root, because shared
  prefixes like `gr`, `hea` and `tr` are stored once (line 1).

Children can be a `TreeMap` (sorted, any characters, O(log k) lookups), a `HashMap` (unsorted, expected O(1)
lookups) or a `Node[26]` array when the alphabet is the 26 lower-case letters (direct indexing, but 26 references per
node even when most are empty).

## Prefix search with a sorted set

For a few thousand words that change rarely, a sorted set may be all you need. `TreeSet.tailSet(prefix)` returns "a
view of the portion of this set whose elements are greater than or equal to" the prefix, and every word that starts
with the prefix comes first in that view. `Stream.takeWhile` (since Java 9) keeps "the longest prefix of elements"
that match, so it stops at the first word that does not start with the prefix (line 3):

```java
sorted.tailSet("gr").stream().takeWhile(s -> s.startsWith("gr")).toList();   // toList since Java 16
```

`subSet("h", true, "h" + Character.MAX_VALUE, false)` from `NavigableSet` gives the same range for ordinary text, but
it misses words whose next character is `Character.MAX_VALUE` itself, so the `takeWhile` version is the safer one.
Each query costs O(log n) to find the start plus the matches. A trie wins when there are many words with long shared
prefixes, or when the search walks letter by letter, as in a word game.

## Union-find: groups that only merge

Union-find keeps elements in disjoint groups and answers one question fast: are these two in the same group? Each
element has a parent link; a root (an element that is its own parent) names the group.

- `find(x)` follows parent links to the root.
- `union(a, b)` finds both roots and, if they differ, links one under the other. It returns false if a and b were
  already in one group, which is how union-find spots the redundant edge in an undirected graph (line 4).

```mermaid
flowchart BT
  asha["asha (0)"] --> ben["ben (1)"]
  esi["esi (4)"] --> ben
  chen["chen (2)"] --> dev["dev (3)"]
  hana["hana (7)"] --> dev
  farah["farah (5)"] --> gopal["gopal (6)"]
```

The diagram shows the parent links after line 5's unions: three groups with roots ben, dev and gopal.

**Why the two improvements matter.** The naive version always links the first root under the second. Joining 0 to 1,
1 to 2 and so on to 9,999 builds a chain, and `find(0)` follows 9,999 links. Calling `find` on every element costs
9,999 + 9,998 + ... + 0 = 49,995,000 steps (line 6).

- **Union by size** links the smaller tree under the larger one. An element's depth grows only when its tree is
  joined to one at least as large, so its group at least doubles each time, and no element is deeper than log2(n).
  On the chain input every element ends up one link from the root.
- **Path halving** makes each node visited by `find` point to its grandparent, so repeated finds get shorter:
  `parent[x] = parent[parent[x]]`.

With both, the same input takes 9,999 steps, one per element (line 6). Groups only merge; union-find cannot split a
group, so it suits problems where connections are only ever added.

## Common mistakes

- Forgetting the end-of-word flag, so `contains("tre")` returns true for any prefix.
- Using a `Node[26]` trie for input with capitals, digits or other characters, and getting
  `ArrayIndexOutOfBoundsException`.
- Comparing elements instead of roots: `parent[a] == parent[b]` is wrong once trees are more than one level deep; compare
  `find(a) == find(b)`.
- Linking `a` under `b` instead of `find(a)` under `find(b)`, which loses the rest of a's group.
- Leaving out union by size and getting O(n) finds on chain-shaped input.

## Worked example

`TriesUnionFind.java` builds a trie of lesson slugs, completes prefixes with the trie and with a `TreeSet`, groups
learners who studied together with union-find, and measures the naive and improved versions on a chain. Run it with
`java TriesUnionFind.java`.

```java
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import java.util.TreeSet;

public class TriesUnionFind {
    // A trie: one node per distinct prefix. Children in a TreeMap so that listing is alphabetical.
    static class Trie {
        static class Node {
            final Map<Character, Node> children = new TreeMap<>();
            boolean word;                        // true if a word ends here
        }
        final Node root = new Node();
        int nodes = 1;

        void insert(String w) {
            Node n = root;
            for (char c : w.toCharArray()) {
                Node next = n.children.get(c);
                if (next == null) { next = new Node(); n.children.put(c, next); nodes++; }
                n = next;
            }
            n.word = true;
        }

        Node walk(String prefix) {               // the node for a prefix, or null
            Node n = root;
            for (char c : prefix.toCharArray()) {
                n = n.children.get(c);
                if (n == null) return null;
            }
            return n;
        }

        boolean contains(String w) { Node n = walk(w); return n != null && n.word; }
        boolean startsWith(String p) { return walk(p) != null; }

        List<String> complete(String prefix) {
            List<String> out = new ArrayList<>();
            Node n = walk(prefix);
            if (n != null) collect(n, new StringBuilder(prefix), out);
            return out;
        }

        void collect(Node n, StringBuilder sb, List<String> out) {
            if (n.word) out.add(sb.toString());
            for (var e : n.children.entrySet()) {
                sb.append(e.getKey());
                collect(e.getValue(), sb, out);
                sb.deleteCharAt(sb.length() - 1);
            }
        }
    }

    // Union-find (disjoint sets): parent links up to a root that names the group.
    static class UnionFind {
        final int[] parent, size;
        final boolean bySize;                    // false: the naive version for comparison
        long steps;                              // parent links followed by find
        int groups;

        UnionFind(int n, boolean bySize) {
            parent = new int[n]; size = new int[n]; groups = n; this.bySize = bySize;
            for (int i = 0; i < n; i++) { parent[i] = i; size[i] = 1; }
        }

        int find(int x) {
            while (parent[x] != x) {
                if (bySize) parent[x] = parent[parent[x]];   // path halving: point to the grandparent
                x = parent[x];
                steps++;
            }
            return x;
        }

        boolean union(int a, int b) {            // false if a and b were already in one group
            int ra = find(a), rb = find(b);
            if (ra == rb) return false;
            if (bySize && size[ra] > size[rb]) { int t = ra; ra = rb; rb = t; }
            parent[ra] = rb;                     // the smaller tree goes under the larger one
            size[rb] += size[ra];
            groups--;
            return true;
        }
    }

    public static void main(String[] args) {
        String[] slugs = {"hash", "heap", "heaps", "graph", "graphs", "greedy", "tree", "trees", "trie"};
        Trie trie = new Trie();
        for (String s : slugs) trie.insert(s);
        int letters = 0;
        for (String s : slugs) letters += s.length();
        System.out.println("1 " + slugs.length + " words, " + letters + " letters, " + trie.nodes + " nodes; contains tree "
                + trie.contains("tree") + ", contains tre " + trie.contains("tre") + ", startsWith tre " + trie.startsWith("tre"));
        System.out.println("2 complete: gr " + trie.complete("gr") + ", h " + trie.complete("h") + ", x " + trie.complete("x"));

        TreeSet<String> sorted = new TreeSet<>(List.of(slugs));
        System.out.println("3 TreeSet range: gr " + sorted.tailSet("gr").stream().takeWhile(s -> s.startsWith("gr")).toList()
                + ", h " + sorted.subSet("h", true, "h" + Character.MAX_VALUE, false));

        String[] learners = {"asha", "ben", "chen", "dev", "esi", "farah", "gopal", "hana"};
        int[][] studiedTogether = {{0, 1}, {2, 3}, {1, 4}, {5, 6}, {4, 0}, {3, 7}};
        UnionFind uf = new UnionFind(learners.length, true);
        for (int[] p : studiedTogether)
            if (!uf.union(p[0], p[1]))
                System.out.println("4 " + learners[p[0]] + " and " + learners[p[1]] + " were already in one group");
        Map<Integer, List<String>> byRoot = new TreeMap<>();
        for (int i = 0; i < learners.length; i++)
            byRoot.computeIfAbsent(uf.find(i), k -> new ArrayList<>()).add(learners[i]);
        System.out.println("5 " + uf.groups + " groups: " + byRoot.values() + "; asha with esi " + (uf.find(0) == uf.find(4))
                + ", asha with hana " + (uf.find(0) == uf.find(7)));

        int n = 10_000;
        for (boolean bySize : new boolean[] {false, true}) {
            UnionFind chain = new UnionFind(n, bySize);
            for (int i = 0; i + 1 < n; i++) chain.union(i, i + 1);
            chain.steps = 0;
            for (int i = 0; i < n; i++) chain.find(i);
            System.out.printf(java.util.Locale.ROOT, "6 a chain of %,d unions, then find on every element: %s %,d steps%n",
                    n - 1, bySize ? "union by size with path halving" : "naive", chain.steps);
        }
    }
}
```

Output on JDK 25 (JDK 21 gives the same):

```text
1 9 words, 43 letters, 26 nodes; contains tree true, contains tre false, startsWith tre true
2 complete: gr [graph, graphs, greedy], h [hash, heap, heaps], x []
3 TreeSet range: gr [graph, graphs, greedy], h [hash, heap, heaps]
4 esi and asha were already in one group
5 3 groups: [[asha, ben, esi], [chen, dev, hana], [farah, gopal]]; asha with esi true, asha with hana false
6 a chain of 9,999 unions, then find on every element: naive 49,995,000 steps
6 a chain of 9,999 unions, then find on every element: union by size with path halving 9,999 steps
```

Line 1's 26 nodes include the root: 25 distinct non-empty prefixes plus the root. Line 4 comes from the pair (esi,
asha): asha and esi were already joined through ben. Line 6's naive total is 10,000 × 9,999 / 2.

## Practice and self-review

1. Add `delete(String)` to the trie: clear the word flag, then remove nodes that no longer lead to any word.
2. Add `countWithPrefix(String)` in O(L) by storing, in every node, how many words pass through it.
3. Use union-find to count the connected components of an undirected graph with 6 vertices and edges 0-1, 1-2 and
   3-4, and check the answer (3) with the BFS from the graphs lesson.
4. The Practice room exercise for this lesson asks for the earliest time at which every learner is connected, from a
   log of study-group joins.

Self-review: why does union by size keep every element within log2(n) links of its root?

## References

- [TreeSet (JDK 25 API): tailSet and subSet](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/TreeSet.html)
- [NavigableSet (JDK 25 API)](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/NavigableSet.html)
- [Stream (JDK 25 API): takeWhile and toList](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/stream/Stream.html)
- [TreeMap (JDK 25 API)](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/TreeMap.html)
- [Character.MAX_VALUE (JDK 25 API)](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/lang/Character.html#MAX_VALUE)
