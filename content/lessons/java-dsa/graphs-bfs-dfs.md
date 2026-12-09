**Baseline:** Java 25; everything here also works on Java 21. **Prerequisites:** "Heaps and priority queues: a
binary heap by hand, PriorityQueue and comparators, and top-k" in this topic.

## What you will learn

- What a graph is (vertices, edges, directed or undirected) and how to store one: adjacency lists and adjacency
  matrices.
- Breadth-first search (BFS), and why it finds shortest paths when every edge counts the same.
- Depth-first search (DFS), recursive and with an explicit stack, and why the recursive version can fail on deep
  graphs.
- Connected components: splitting a graph into groups that are linked to each other.

Where this shows up: lesson prerequisites, service dependencies, build module graphs, social links between learners,
routes on a map, and any grid you can move around. Interviews use graphs in many forms ("number of islands", "can
these courses be finished", "fewest moves") and most of them start with BFS or DFS. Directed acyclic graphs,
topological sort and weighted shortest paths (Dijkstra) are the next lesson in this topic.

## Vertices and edges

A **graph** is a set of **vertices** (nodes) and **edges** between pairs of them.

- In a **directed** graph each edge has a direction: "basics must come before collections" goes one way.
- In an **undirected** graph an edge links both ways: if Asha studies with Ben, Ben studies with Asha.
- A tree is a special graph: connected, with no cycles. General graphs can have cycles, so every traversal needs a
  **visited** set, or it can loop forever.

Costs are written with V for the number of vertices and E for the number of edges.

## Storing a graph

- **Adjacency list:** for each vertex, the list of vertices its edges lead to. In Java, a
  `Map<String, List<String>>` for named vertices, or a `List<List<Integer>>` or `int[][]` for vertices numbered 0 to
  V - 1. Space is O(V + E), and listing a vertex's neighbours costs only as many steps as it has neighbours. An
  undirected edge is stored twice, once in each direction.
- **Adjacency matrix:** a V × V `boolean[][]`, true where an edge exists. Checking one edge is O(1), but space is O(V²)
  and listing neighbours is O(V) even for a vertex with none.

Most real graphs are **sparse**: far fewer edges than V². Line 2 of the worked example compares the two for 10,000
vertices and 30,000 undirected edges: a matrix needs 100,000,000 cells, adjacency lists 60,000 entries. Use lists
unless the graph is small and dense or you mainly ask "is there an edge between these two?".

Line 1 prints the lesson-prerequisite graph used below, built with `computeIfAbsent` so that every vertex appears
even if no edge leaves it.

## Breadth-first search

BFS starts at one vertex and visits vertices in order of their distance from it, counted in edges: first the start,
then all its neighbours, then their unvisited neighbours, and so on. A queue (`ArrayDeque`) keeps that order.

```mermaid
flowchart LR
    accTitle: The lesson-prerequisite graph and its BFS distances from basics
    accDescr: basics, at distance 0, leads to collections and oop, at distance 1. collections leads to streams and oop leads to collections and testing; streams and testing are at distance 2. Both lead to spring-core at distance 3, which leads to spring-data at distance 4. A separate part of the graph has git leading to ci, which BFS from basics never reaches.
    B["basics (0)"] --> C["collections (1)"]
    B --> O["oop (1)"]
    O --> C
    C --> S["streams (2)"]
    O --> T["testing (2)"]
    S --> SC["spring-core (3)"]
    T --> SC
    SC --> SD["spring-data (4)"]
    G["git"] --> CI["ci"]
```

The worked example's `shortestPath`:

1. Put the start in the queue with distance 0.
2. Take the next vertex from the queue. For each neighbour without a distance yet, set its distance to one more than
   the current vertex, remember the current vertex as its **parent**, and add it to the queue.
3. When the queue is empty, follow parents back from the target to rebuild the path.

Because vertices leave the queue in order of distance, the first time BFS reaches a vertex is along a shortest path,
when every edge counts as one step. Each vertex enters the queue once and each edge is looked at once: O(V + E) time,
O(V) space.

Line 3 shows the distances from `basics`, the shortest path to `spring-data` (4 edges), and an empty path to `ci`,
which cannot be reached. There are two shortest paths to `spring-data`; BFS returns the one it finds first, which
depends on the order of the adjacency lists.

Mark a vertex as seen **when you add it to the queue**, not when you take it out, or the same vertex can be queued many
times.

## Depth-first search

DFS goes as deep as it can along one path, then backs up and tries the next branch. The recursive form is short:
visit the vertex, mark it seen, then call DFS on each unseen neighbour. It is O(V + E) time and uses O(V) space for the
seen set and the call stack.

DFS does not find shortest paths, but it is the base of many other algorithms: connected components, cycle detection,
topological sort, and exploring every configuration in backtracking.

The iterative form replaces the call stack with an `ArrayDeque` used as a stack. Pushing a vertex's neighbours in
reverse order makes it visit them in the same order as the recursive version; line 4 shows both producing
`[basics, collections, streams, spring-core, spring-data, oop, testing]`.

Why bother with the iterative form? Each recursive call uses space on the thread's stack, and the JVM specification
says that "if the computation in a thread requires a larger Java Virtual Machine stack than is permitted, the Java
Virtual Machine throws a `StackOverflowError`". The default stack size "depends on the platform" (the `java` tool
documentation lists 1024 KB for Linux/x64), and `-Xss` changes it. Line 6 runs DFS along a chain of 1,000,000
vertices: the recursive version throws `StackOverflowError`, and the iterative version visits all 1,000,000. Use the
iterative form when the depth can be large, such as long chains, big grids or user-supplied data.

## Connected components

In an undirected graph, a **connected component** is a group of vertices that can all reach each other. To find them
all, loop over every vertex; each time you meet one not yet seen, start a DFS (or BFS) from it. Everything that search
reaches is one component. The total is still O(V + E), because the seen set is shared and each vertex is visited once.

Line 5 groups learners who study together into `[[asha, ben, chen, gil], [dev, esi], [fay]]`. Fay has only a
self-loop and forms a group of one.

## Common mistakes

- No visited set, so a cycle makes the search run forever.
- Marking vertices visited when they leave the BFS queue instead of when they enter it.
- Using DFS to find a shortest path in an unweighted graph; use BFS.
- Recursive DFS on a graph that can be very deep, ending in `StackOverflowError`.
- Forgetting vertices that have no outgoing edges, so `graph.get(v)` returns `null`.
- Storing an undirected edge in one direction only.
- Using an adjacency matrix for a large sparse graph.

## Worked example

`Graphs.java` builds the lesson-prerequisite graph as an adjacency list, compares the size of a matrix and lists, runs
BFS with distances and a shortest path, runs DFS recursively and with a stack, finds study groups, and runs both DFS
versions on a chain of 1,000,000 vertices.

```java
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Deque;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

public class Graphs {
    // Adjacency list: each vertex maps to the vertices its edges lead to. LinkedHashMap keeps the output in insertion order.
    static Map<String, List<String>> directed(String[][] edges) {
        Map<String, List<String>> graph = new LinkedHashMap<>();
        for (String[] e : edges) {
            graph.computeIfAbsent(e[0], k -> new ArrayList<>()).add(e[1]);
            graph.computeIfAbsent(e[1], k -> new ArrayList<>());     // make sure every vertex appears
        }
        return graph;
    }

    static Map<String, List<String>> undirected(String[][] edges) {
        Map<String, List<String>> graph = new LinkedHashMap<>();
        for (String[] e : edges) {
            graph.computeIfAbsent(e[0], k -> new ArrayList<>()).add(e[1]);
            graph.computeIfAbsent(e[1], k -> new ArrayList<>()).add(e[0]);   // an undirected edge is stored both ways
        }
        return graph;
    }

    // Breadth-first search: visits vertices in order of distance (number of edges) from the start. O(V + E).
    static List<String> shortestPath(Map<String, List<String>> graph, String from, String to, Map<String, Integer> distance) {
        Map<String, String> parent = new HashMap<>();
        Deque<String> queue = new ArrayDeque<>();
        distance.put(from, 0);
        queue.add(from);
        while (!queue.isEmpty()) {
            String v = queue.poll();
            for (String next : graph.get(v)) {
                if (distance.containsKey(next)) continue;            // seen already, at the same or a shorter distance
                distance.put(next, distance.get(v) + 1);
                parent.put(next, v);
                queue.add(next);
            }
        }
        if (!distance.containsKey(to)) return List.of();
        List<String> path = new ArrayList<>();
        for (String v = to; v != null; v = parent.get(v)) path.add(v);
        Collections.reverse(path);
        return path;
    }

    // Depth-first search, recursive: goes as deep as it can before backing up. O(V + E) time, O(V) stack.
    static void dfs(Map<String, List<String>> graph, String v, Set<String> seen, List<String> order) {
        if (!seen.add(v)) return;
        order.add(v);
        for (String next : graph.get(v)) dfs(graph, next, seen, order);
    }

    // Depth-first search with an explicit stack: the same idea without recursion, so depth is limited only by memory.
    static List<String> dfsIterative(Map<String, List<String>> graph, String start) {
        List<String> order = new ArrayList<>();
        Set<String> seen = new HashSet<>();
        Deque<String> stack = new ArrayDeque<>();
        stack.push(start);
        while (!stack.isEmpty()) {
            String v = stack.pop();
            if (!seen.add(v)) continue;
            order.add(v);
            List<String> next = graph.get(v);
            for (int i = next.size() - 1; i >= 0; i--) stack.push(next.get(i));   // reversed, so the first neighbour is visited first
        }
        return order;
    }

    static List<List<String>> components(Map<String, List<String>> graph) {
        Set<String> seen = new HashSet<>();
        List<List<String>> groups = new ArrayList<>();
        for (String v : graph.keySet()) {
            if (seen.contains(v)) continue;
            List<String> group = new ArrayList<>();
            dfs(graph, v, seen, group);
            groups.add(group);
        }
        return groups;
    }

    static int depthRecursive(int[][] next, int v) {                 // visits a chain one call per vertex
        int count = 1;
        for (int w : next[v]) count += depthRecursive(next, w);
        return count;
    }

    static int depthIterative(int[][] next, int start) {
        int count = 0;
        Deque<Integer> stack = new ArrayDeque<>();
        stack.push(start);
        while (!stack.isEmpty()) {
            int v = stack.pop();
            count++;
            for (int w : next[v]) stack.push(w);
        }
        return count;
    }

    public static void main(String[] args) {
        String[][] prerequisites = {                                 // "a must come before b"
            {"basics", "collections"}, {"basics", "oop"}, {"oop", "collections"}, {"collections", "streams"},
            {"oop", "testing"}, {"streams", "spring-core"}, {"testing", "spring-core"}, {"spring-core", "spring-data"},
            {"git", "ci"}
        };
        Map<String, List<String>> lessons = directed(prerequisites);
        System.out.println("1 adjacency list: " + lessons);

        int v = 10_000, e = 30_000;
        System.out.printf(Locale.ROOT, "2 %,d vertices, %,d undirected edges: matrix %,d cells, adjacency lists %,d entries%n",
                v, e, (long) v * v, 2L * e);

        Map<String, Integer> distance = new LinkedHashMap<>();
        List<String> path = shortestPath(lessons, "basics", "spring-data", distance);
        System.out.println("3 BFS from basics: distances " + distance + "; shortest path to spring-data " + path
                + "; to ci " + shortestPath(lessons, "basics", "ci", new HashMap<>()));

        List<String> recursive = new ArrayList<>();
        dfs(lessons, "basics", new HashSet<>(), recursive);
        System.out.println("4 DFS from basics: recursive " + recursive + ", iterative " + dfsIterative(lessons, "basics"));

        Map<String, List<String>> studyPairs = undirected(new String[][] {
            {"asha", "ben"}, {"ben", "chen"}, {"dev", "esi"}, {"fay", "fay"}, {"gil", "asha"}});
        System.out.println("5 study groups (connected components): " + components(studyPairs));

        int n = 1_000_000;
        int[][] chain = new int[n][];                                // vertex i has one edge, to i + 1
        for (int i = 0; i < n - 1; i++) chain[i] = new int[] {i + 1};
        chain[n - 1] = new int[0];
        String recursiveResult;
        try {
            recursiveResult = "visited " + depthRecursive(chain, 0);
        } catch (StackOverflowError error) {
            recursiveResult = "StackOverflowError";
        }
        System.out.printf(Locale.ROOT, "6 a chain of %,d vertices: recursive DFS %s, iterative DFS visited %,d%n",
                n, recursiveResult, depthIterative(chain, 0));
    }
}
```

Output (JDK 25; the same on JDK 21):

```text
1 adjacency list: {basics=[collections, oop], collections=[streams], oop=[collections, testing], streams=[spring-core], testing=[spring-core], spring-core=[spring-data], spring-data=[], git=[ci], ci=[]}
2 10,000 vertices, 30,000 undirected edges: matrix 100,000,000 cells, adjacency lists 60,000 entries
3 BFS from basics: distances {basics=0, collections=1, oop=1, streams=2, testing=2, spring-core=3, spring-data=4}; shortest path to spring-data [basics, collections, streams, spring-core, spring-data]; to ci []
4 DFS from basics: recursive [basics, collections, streams, spring-core, spring-data, oop, testing], iterative [basics, collections, streams, spring-core, spring-data, oop, testing]
5 study groups (connected components): [[asha, ben, chen, gil], [dev, esi], [fay]]
6 a chain of 1,000,000 vertices: recursive DFS StackOverflowError, iterative DFS visited 1,000,000
```

What to notice:

- **Line 1:** every vertex is a key, including those with no outgoing edges, such as `spring-data` and `ci`.
- **Line 2:** for a sparse graph, a matrix is more than a thousand times bigger than adjacency lists.
- **Line 3:** BFS distances grow level by level, and an unreachable vertex gives an empty path.
- **Line 4:** the stack version visits in the same order as the recursive one.
- **Line 5:** three components, including a group of one.
- **Line 6:** a million levels of recursion overflow the stack; a million iterations of a loop do not.

## Practice and self-review

1. Change `shortestPath` to return every vertex within 2 edges of the start.
2. Detect whether an undirected graph has a cycle with DFS (hint: a neighbour that is seen and is not the parent).
3. Count the connected components of `studyPairs` with BFS instead of DFS and check you get the same groups.
4. The Practice room exercise for this lesson asks you to find the fewest moves across a grid with walls, treating
   each cell as a vertex.

Self-review: why does the first visit in BFS give the shortest path, and why is that not true for DFS?

## References

- [ArrayDeque (JDK 25 API): used as a FIFO queue for BFS and a LIFO stack for DFS](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/ArrayDeque.html)
- [Map.computeIfAbsent (JDK 25 API)](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/Map.html#computeIfAbsent(K,java.util.function.Function))
- [StackOverflowError (JDK 25 API)](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/lang/StackOverflowError.html)
- [JVM Specification, Java SE 25, 2.5.2: Java Virtual Machine stacks and StackOverflowError](https://docs.oracle.com/javase/specs/jvms/se25/html/jvms-2.html#jvms-2.5.2)
- [The java command (JDK 25): -Xss and its default per platform](https://docs.oracle.com/en/java/javase/25/docs/specs/man/java.html)
