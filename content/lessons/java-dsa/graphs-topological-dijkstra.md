**Baseline:** Java 25; everything here also works on Java 21. **Prerequisites:** "Graphs, part 1: adjacency lists,
breadth-first and depth-first search, and connected components" in this topic.

## What you will learn

- What a directed acyclic graph (DAG) is, and how a topological sort puts its vertices in an order that respects every
  edge.
- Two ways to sort: Kahn's algorithm with in-degrees and a queue, and DFS with reverse finishing order.
- How both of them detect a cycle, and how DFS can report the cycle itself.
- Dijkstra's algorithm for shortest paths with weights, built on `PriorityQueue`, and why it needs non-negative
  weights.

Where this shows up: build tools ordering modules, schedulers running jobs after the jobs they depend on, database
migrations, spreadsheet recalculation, course and lesson prerequisites, and routing by latency or cost. Interviews
ask "can all these courses be finished, and in what order", "find the cheapest route" and "how long until every
server has the message".

## Directed acyclic graphs and topological order

In the previous lesson's prerequisite graph, an edge `a -> b` means "a must come before b". A **topological order**
lists every vertex so that each edge goes from earlier to later. It exists exactly when the graph has no directed
cycle: if `a` must come before `b` and `b` before `a`, no order works. A directed graph without cycles is a **DAG**.

A DAG usually has many valid orders. Any order that respects every edge is correct, so tests should check the edges,
not compare with one expected list.

## Kahn's algorithm

The **in-degree** of a vertex is the number of edges coming into it: how many prerequisites it still waits for.

1. Count the in-degree of every vertex.
2. Put every vertex with in-degree 0 in a queue: nothing has to come before them.
3. Take a vertex from the queue and append it to the order. For each edge leaving it, lower the target's in-degree by
   one; when a target reaches 0, add it to the queue.
4. When the queue is empty, the order is complete if it holds every vertex.

```mermaid
flowchart LR
    accTitle: Kahn's algorithm on part of the prerequisite graph
    accDescr: basics has in-degree 0 and is taken first. That lowers oop to 0 and collections to 1. Taking oop lowers collections to 0 and testing to 0. Taking collections lowers streams to 0. Each vertex is taken only when everything before it has been taken.
    B["basics (in 0)"] --> O["oop (in 1)"]
    B --> C["collections (in 2)"]
    O --> C
    O --> T["testing (in 1)"]
    C --> S["streams (in 1)"]
```

Each vertex is queued once and each edge lowers one counter once: O(V + E) time and O(V) extra space. Line 1 of the
worked example gives `[basics, git, oop, ci, collections, testing, streams, spring-core, spring-data]`.

**Cycle detection** comes for free. Vertices on a cycle never reach in-degree 0, because each one waits for another.
If the order is shorter than the number of vertices, the graph has a cycle. Line 3 adds the mistaken edge
`spring-data -> oop`: Kahn's algorithm places only 3 of 9 vertices, `[basics, git, ci]`, and everything else is
stuck behind the cycle.

## Topological sort with DFS

DFS gives a second method. Give each vertex one of three states: not visited, **on the current path**, or finished.

- When DFS finishes a vertex (all its descendants are done), add it to a list. Every vertex after it in the graph
  finishes first, so the **reverse** of the finishing order is a topological order (line 2).
- If DFS meets an edge to a vertex that is **on the current path**, that edge closes a cycle. Because the current path
  is on a stack, the code can print the cycle: line 3 reports
  `collections -> streams -> spring-core -> spring-data -> oop -> collections`.

A vertex that is merely finished is not a cycle: in `basics -> oop -> collections` and `basics -> collections`,
collections is reached twice, but never while it is still on the path. That is why two states (seen or not) are not
enough for directed graphs. The cost is O(V + E), with the recursion depth limits from the previous lesson.

Use Kahn when you want an order and a simple cycle check; use DFS when you need to report the cycle.

## Weighted shortest paths: Dijkstra

BFS finds the path with the fewest edges. When edges have weights, such as milliseconds of latency, the shortest path
is the one with the smallest total weight, and it may use more edges. Line 5 shows it: the direct Mumbai to Kolkata
link takes 60 ms, but going through Delhi takes 31 ms.

**Dijkstra's algorithm** works when no weight is negative:

1. Set every distance to infinity, the source to 0, and put the source in a priority queue keyed by distance.
2. Poll the closest vertex not yet **settled** and settle it: its distance is now final.
3. **Relax** each edge leaving it: if going through this vertex makes a neighbour closer, lower that neighbour's
   distance, remember the parent, and add the neighbour to the queue with the new distance.
4. Repeat until the queue is empty. Parents give the routes.

Java's `PriorityQueue` has no operation to lower the priority of an element already in the queue, and its
`remove(Object)` is linear. The usual Java approach is the one in the worked example: add the vertex again with the
smaller distance and, when an old entry comes out later, skip it because the vertex is already settled. Line 4 settled
5 vertices and skipped 2 stale entries. The queue can hold up to E entries, each costing O(log E) to add or poll, so the
total is O((V + E) log E) time and O(V + E) space.

Why it needs non-negative weights: settling assumes nothing found later can be shorter, because every other route is
already at least as long and weights can only add. A negative edge breaks that. Line 6 has edges `0 -> 1` costing 2,
`0 -> 2` costing 3 and `2 -> 1` costing -2. Dijkstra settles vertex 1 at 2 before it looks at vertex 2, so it reports 2,
though the path through vertex 2 costs 1. Negative weights need a different shortest-path algorithm.

Two Java details:

- Keep distances in `long`. Summing many `int` weights can overflow, and the JLS says an overflowing integer addition
  keeps "the low-order bits of the mathematical sum", so the sign can flip (line 7).
- If you use `Long.MAX_VALUE` as infinity, never add a weight to it: it wraps around to a large negative number. Only
  relax from settled vertices, whose distances are finite.

## Common mistakes

- Topologically sorting a graph without checking that every vertex was placed, so a cycle goes unnoticed.
- Detecting cycles in a directed graph with a plain visited set, which reports a cycle wherever two paths meet.
- Testing a topological sort against one fixed order when several are valid.
- Running Dijkstra with negative weights, or using BFS when edges have different weights.
- Treating every polled entry as current instead of skipping stale ones.
- `int` distances that overflow, or adding a weight to `Long.MAX_VALUE`.

## Worked example

`OrderAndDistance.java` orders the lesson-prerequisite graph with Kahn's algorithm and with DFS, breaks it with one
bad edge and finds the cycle both ways, runs Dijkstra on latencies between five data centres, shows a negative edge
giving a wrong answer, and shows integer overflow.

```java
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.Deque;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.PriorityQueue;

public class OrderAndDistance {
    static Map<String, List<String>> graph(String[][] edges) {
        Map<String, List<String>> g = new LinkedHashMap<>();
        for (String[] e : edges) {
            g.computeIfAbsent(e[0], k -> new ArrayList<>()).add(e[1]);
            g.computeIfAbsent(e[1], k -> new ArrayList<>());
        }
        return g;
    }

    // Kahn's algorithm: repeatedly take a vertex with no remaining incoming edges. O(V + E).
    static List<String> kahn(Map<String, List<String>> g) {
        Map<String, Integer> inDegree = new HashMap<>();
        for (String v : g.keySet()) inDegree.putIfAbsent(v, 0);
        for (List<String> targets : g.values()) for (String t : targets) inDegree.merge(t, 1, Integer::sum);
        Deque<String> ready = new ArrayDeque<>();
        for (String v : g.keySet()) if (inDegree.get(v) == 0) ready.add(v);
        List<String> order = new ArrayList<>();
        while (!ready.isEmpty()) {
            String v = ready.poll();
            order.add(v);
            for (String t : g.get(v)) if (inDegree.merge(t, -1, Integer::sum) == 0) ready.add(t);
        }
        return order;                                    // shorter than g.size() means there is a cycle
    }

    // DFS with three states: 0 = not visited, 1 = on the current path, 2 = finished. Reverse finishing order is a topological order.
    static List<String> dfsOrder(Map<String, List<String>> g, List<String> cycle) {
        Map<String, Integer> state = new HashMap<>();
        Deque<String> path = new ArrayDeque<>();
        List<String> finished = new ArrayList<>();
        for (String v : g.keySet()) if (state.getOrDefault(v, 0) == 0 && !visit(g, v, state, path, finished, cycle)) return List.of();
        Collections.reverse(finished);
        return finished;
    }

    static boolean visit(Map<String, List<String>> g, String v, Map<String, Integer> state, Deque<String> path,
                         List<String> finished, List<String> cycle) {
        state.put(v, 1);
        path.addLast(v);
        for (String t : g.get(v)) {
            int s = state.getOrDefault(t, 0);
            if (s == 1) {                                // an edge back to the current path: a cycle
                List<String> onPath = new ArrayList<>(path);
                cycle.addAll(onPath.subList(onPath.indexOf(t), onPath.size()));
                cycle.add(t);
                return false;
            }
            if (s == 0 && !visit(g, t, state, path, finished, cycle)) return false;
        }
        path.removeLast();
        state.put(v, 2);
        finished.add(v);
        return true;
    }

    record Edge(int to, int weight) { }

    // Dijkstra with a PriorityQueue: settle the closest unsettled vertex, then relax its edges. Weights must not be negative.
    static long[] dijkstra(List<List<Edge>> g, int source, int[] parent, int[] counts) {
        long[] dist = new long[g.size()];
        Arrays.fill(dist, Long.MAX_VALUE);               // "infinity"; never add to it
        Arrays.fill(parent, -1);
        boolean[] settled = new boolean[g.size()];
        PriorityQueue<long[]> pq = new PriorityQueue<>((a, b) -> Long.compare(a[0], b[0]));   // {distance, vertex}
        dist[source] = 0;
        pq.add(new long[] {0, source});
        while (!pq.isEmpty()) {
            long[] top = pq.poll();
            int v = (int) top[1];
            if (settled[v]) { counts[1]++; continue; }   // a stale entry: v was settled with a shorter distance
            settled[v] = true;
            counts[0]++;
            for (Edge e : g.get(v)) {
                if (settled[e.to()]) continue;
                long candidate = dist[v] + e.weight();
                if (candidate < dist[e.to()]) {          // relax: a shorter way to e.to() through v
                    dist[e.to()] = candidate;
                    parent[e.to()] = v;
                    pq.add(new long[] {candidate, e.to()});   // no decrease-key: add again, skip the old entry later
                }
            }
        }
        return dist;
    }

    static List<List<Edge>> weighted(int n, int[][] edges) {
        List<List<Edge>> g = new ArrayList<>();
        for (int i = 0; i < n; i++) g.add(new ArrayList<>());
        for (int[] e : edges) g.get(e[0]).add(new Edge(e[1], e[2]));
        return g;
    }

    static String route(String[] names, int[] parent, int to) {
        List<String> path = new ArrayList<>();
        for (int v = to; v != -1; v = parent[v]) path.add(names[v]);
        Collections.reverse(path);
        return String.join(" -> ", path);
    }

    public static void main(String[] args) {
        String[][] prerequisites = {
            {"basics", "collections"}, {"basics", "oop"}, {"oop", "collections"}, {"collections", "streams"},
            {"oop", "testing"}, {"streams", "spring-core"}, {"testing", "spring-core"}, {"spring-core", "spring-data"},
            {"git", "ci"}
        };
        Map<String, List<String>> lessons = graph(prerequisites);
        System.out.println("1 Kahn order: " + kahn(lessons));
        System.out.println("2 DFS order:  " + dfsOrder(lessons, new ArrayList<>()));

        String[][] withCycle = Arrays.copyOf(prerequisites, prerequisites.length + 1);
        withCycle[prerequisites.length] = new String[] {"spring-data", "oop"};   // a mistake: oop now depends on spring-data
        Map<String, List<String>> broken = graph(withCycle);
        List<String> partial = kahn(broken);
        List<String> cycle = new ArrayList<>();
        dfsOrder(broken, cycle);
        System.out.println("3 with spring-data -> oop: Kahn placed " + partial.size() + " of " + broken.size() + " " + partial
                + "; DFS found the cycle " + String.join(" -> ", cycle));

        String[] dc = {"mumbai", "pune", "chennai", "delhi", "kolkata"};   // round-trip latency between data centres, in ms
        List<List<Edge>> net = weighted(5, new int[][] {
            {0, 1, 4}, {0, 2, 25}, {0, 3, 22}, {1, 2, 18}, {1, 3, 20}, {2, 4, 30}, {3, 4, 9}, {0, 4, 60}});
        int[] parent = new int[5], counts = new int[2];
        long[] dist = dijkstra(net, 0, parent, counts);
        System.out.println("4 Dijkstra from mumbai: " + Arrays.toString(dist) + "; settled " + counts[0] + ", stale entries skipped " + counts[1]);
        int direct = net.get(0).stream().filter(e -> e.to() == 4).findFirst().orElseThrow().weight();
        System.out.println("5 fastest to kolkata: " + route(dc, parent, 4) + " (" + dist[4] + " ms); the direct link, the fewest hops, takes " + direct + " ms");

        List<List<Edge>> negative = weighted(3, new int[][] {{0, 1, 2}, {0, 2, 3}, {2, 1, -2}});
        long[] wrong = dijkstra(negative, 0, new int[3], new int[2]);
        System.out.println("6 with a -2 edge, Dijkstra says the distance to vertex 1 is " + wrong[1] + "; the path 0 -> 2 -> 1 costs 1");

        System.out.println("7 Integer.MAX_VALUE + 1 = " + (Integer.MAX_VALUE + 1) + ", Long.MAX_VALUE + 4 = " + (Long.MAX_VALUE + 4));
    }
}
```

Output (JDK 25; the same on JDK 21):

```text
1 Kahn order: [basics, git, oop, ci, collections, testing, streams, spring-core, spring-data]
2 DFS order:  [git, ci, basics, oop, testing, collections, streams, spring-core, spring-data]
3 with spring-data -> oop: Kahn placed 3 of 9 [basics, git, ci]; DFS found the cycle collections -> streams -> spring-core -> spring-data -> oop -> collections
4 Dijkstra from mumbai: [0, 4, 22, 22, 31]; settled 5, stale entries skipped 2
5 fastest to kolkata: mumbai -> delhi -> kolkata (31 ms); the direct link, the fewest hops, takes 60 ms
6 with a -2 edge, Dijkstra says the distance to vertex 1 is 2; the path 0 -> 2 -> 1 costs 1
7 Integer.MAX_VALUE + 1 = -2147483648, Long.MAX_VALUE + 4 = -9223372036854775805
```

What to notice:

- **Lines 1 and 2:** two different orders, both valid: every edge goes from earlier to later in each.
- **Line 3:** Kahn's algorithm stops short at 3 of 9; DFS names the cycle.
- **Line 4:** distances from Mumbai; the queue held two stale entries that were skipped.
- **Line 5:** the shortest route by time uses two links, not the direct one.
- **Line 6:** one negative edge and Dijkstra's answer is wrong.
- **Line 7:** integer addition wraps around silently.

## Practice and self-review

1. Write a check that takes a graph and an order and returns whether the order respects every edge. Run it on lines 1
   and 2.
2. Change `kahn` so that, among the vertices ready at the same time, it always takes the alphabetically smallest one
   (hint: a `PriorityQueue<String>` instead of the `ArrayDeque`).
3. Return the full route, not only the distance, for every data centre in line 4.
4. The Practice room exercise for this lesson asks how long it takes until every server has received a message sent
   from one of them.

Self-review: why does the DFS cycle check need a separate state for "on the current path", when the undirected
component search in the previous lesson needed only "seen"?

## References

- [PriorityQueue (JDK 25 API): O(log n) offer and poll, linear remove(Object)](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/PriorityQueue.html)
- [ArrayDeque (JDK 25 API)](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/ArrayDeque.html)
- [Map.merge (JDK 25 API): used to count and lower in-degrees](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/Map.html#merge(K,V,java.util.function.BiFunction))
- [JLS 25, 15.18.2: integer addition overflow keeps the low-order bits](https://docs.oracle.com/javase/specs/jls/se25/html/jls-15.html#jls-15.18.2)
- [Long.MAX_VALUE (JDK 25 API)](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/lang/Long.html#MAX_VALUE)
