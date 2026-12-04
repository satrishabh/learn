**Baseline:** Python 3.15 for the examples; the ideas work in any language. **Prerequisites:** steps 1 to 4 of
this track.

Many interview problems are graphs in disguise: a grid of cells, a list of task dependencies, friends of friends,
words one letter apart. Once you see the graph, two traversals cover most of them. Choose between them by what the
question asks.

## Recognise a graph

- **Things connected to other things:** cells to neighbours, courses to prerequisites, accounts to accounts.
- **"Fewest steps", "minimum moves", "nearest":** shortest path, usually breadth-first search (BFS).
- **"Can you reach", "how many groups", "is there a cycle":** reachability, connected components or cycle checks.
  Either traversal works; depth-first search (DFS) is often the shortest code.
- **"In what order", "is it possible to finish":** a dependency graph and a topological sort.
- **A tree** is a connected graph with no cycles. You don't need a visited set for a tree walked from its root,
  because each node is reached once.

Store a general graph as an **adjacency list**: a dict from each node to a list of neighbours. For a grid, compute
the four neighbours on the fly and check the bounds.

## BFS: level by level

BFS uses a queue. It visits everything one edge away, then two edges away, and so on. So the first time it reaches
a node, it has used the fewest possible edges. That makes BFS the answer for **shortest path in an unweighted
graph**.

**Invariant:** the queue holds nodes in order of distance, and the distances in it differ by at most one. Every
node in the visited set has its final, shortest distance.

**Mark a node visited when you add it to the queue, not when you take it out.** If you wait, the same node can be
queued many times by different neighbours. Distances can stay right, but time and memory grow sharply.

In Python, use `collections.deque` with `append` and `popleft`. `list.pop(0)` shifts every element, so it is O(n).

If edges have different weights, BFS is wrong: the path with fewer edges may cost more. Use Dijkstra's algorithm
with a heap (see the next lesson), or 0-1 BFS when weights are only 0 or 1.

## DFS: go deep first

DFS follows one path as far as it can, then backtracks. Write it with recursion or with an explicit stack. Use it
for components, flood fill, path existence, cycle detection and tree problems. For a tree, choose the order:
pre-order (node first), in-order (left, node, right; sorted order in a binary search tree) or post-order (children
first, as when computing a height).

**Recursion depth:** CPython's default recursion limit is 1,000 frames (`sys.getrecursionlimit()`). A tree or
graph shaped like a long chain goes deeper and raises `RecursionError`. Other languages limit the stack too:
Java throws `StackOverflowError`. In an interview, say "on deep input I'd switch to an explicit stack" and know
how to write it. Raising the limit with `sys.setrecursionlimit` is a workaround, not a fix: a deep enough
recursion can still crash the process.

## Topological order

For "order these tasks so every dependency comes first", use **Kahn's algorithm**. Count each task's unmet
prerequisites (its in-degree). Start with the tasks that have none. Each time you finish a task, lower the count of
the tasks it unlocks, and queue any that reach zero. If you finish fewer tasks than exist, the rest form a
**cycle**, and no valid order exists. Python's standard library has `graphlib.TopologicalSorter` for real code, but
interviewers expect you to write it.

## Complexity

BFS and DFS each visit every node once and look at every edge once (twice for an undirected graph): O(V + E) time.
The visited set and the queue or stack are O(V) space. On an R × C grid, that is O(R × C) time and space, because
each cell has at most four edges.

## Common bugs

- No visited set on a graph with cycles, so the search never ends.
- Marking visited too late in BFS (see above).
- Forgetting bounds checks on a grid, or checking them after indexing.
- Changing the input grid to mark cells visited without saying so. It's fine if you say it and the interviewer
  agrees.
- Starting from only one node when the graph may be disconnected. To count components, loop over every node and
  start a search from each one not yet visited.
- Reversing a dependency's direction. Write `before -> after` down before you code.

## Worked example

**Problem 1:** in a grid of open cells `.` and walls `#`, return the fewest moves (up, down, left, right) from a
start cell to a goal cell, or −1 if the goal can't be reached.

**Approach:** BFS from the start. A `dist` dict is both the visited set and the answer store. Return the distance
when the goal comes off the queue. **Complexity:** O(R × C) time and space.

**Problem 2:** given tasks and `(before, after)` dependencies, return a valid order, or `None` if there is a cycle.
**Complexity:** O(V + E).

The file ends by measuring a 5,001-node chain with an explicit stack, and then with recursion.

Save as `graphs.py`.

```python
import sys
from collections import deque


def shortest_path(grid, start, goal):
    """Fewest moves from start to goal through '.' cells (up, down, left, right), or -1."""
    rows, cols = len(grid), len(grid[0])
    dist = {start: 0}                       # doubles as the visited set
    queue = deque([start])
    while queue:
        r, c = queue.popleft()
        if (r, c) == goal:
            return dist[(r, c)]
        for dr, dc in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            nr, nc = r + dr, c + dc
            if 0 <= nr < rows and 0 <= nc < cols and grid[nr][nc] == "." and (nr, nc) not in dist:
                dist[(nr, nc)] = dist[(r, c)] + 1   # mark when queued, not when popped
                queue.append((nr, nc))
    return -1


def build_order(tasks, deps):
    """Kahn's algorithm. deps holds (before, after) pairs. Returns an order, or None on a cycle."""
    unlocks = {t: [] for t in tasks}
    waiting_on = {t: 0 for t in tasks}      # in-degree: prerequisites not yet done
    for before, after in deps:
        unlocks[before].append(after)
        waiting_on[after] += 1
    ready = deque(t for t in tasks if waiting_on[t] == 0)
    order = []
    while ready:
        task = ready.popleft()
        order.append(task)
        for nxt in unlocks[task]:
            waiting_on[nxt] -= 1
            if waiting_on[nxt] == 0:
                ready.append(nxt)
    return order if len(order) == len(tasks) else None


def depth_recursive(node, children):
    best = 0
    for child in children.get(node, []):
        best = max(best, depth_recursive(child, children))
    return best + 1


def depth_iterative(root, children):
    best, stack = 0, [(root, 1)]
    while stack:
        node, depth = stack.pop()
        best = max(best, depth)
        for child in children.get(node, []):
            stack.append((child, depth + 1))
    return best


grid = ["..#.",
        ".##.",
        "....",
        "#.#."]
print(shortest_path(grid, (0, 0), (0, 3)))
print(shortest_path([".#", "#."], (0, 0), (1, 1)))
print(build_order(["app", "db", "cache", "api"],
                  [("db", "api"), ("cache", "api"), ("api", "app")]))
print(build_order(["a", "b"], [("a", "b"), ("b", "a")]))

tree = {"root": ["x", "y"], "x": ["z"]}
assert depth_recursive("root", tree) == depth_iterative("root", tree) == 3

chain = {i: [i + 1] for i in range(5000)}  # a tree shaped like a linked list
print(depth_iterative(0, chain))
try:
    depth_recursive(0, chain)
except RecursionError:
    print("RecursionError; the limit is", sys.getrecursionlimit())
```

Run `python graphs.py`. Expected output:

```text
7
-1
['db', 'cache', 'api', 'app']
None
5001
RecursionError; the limit is 1000
```

- **First line:** the walls force the path down the left side, along row 2 and back up the right: 7 moves.
- **Second line:** the goal is open but walled off, so BFS empties the queue and returns −1.
- **Fourth line:** `a` and `b` wait for each other. Neither ever reaches zero prerequisites, so the order is
  incomplete and the function reports a cycle.
- **Last two lines:** the explicit stack handles 5,001 levels; the recursive version fails.

## Talk it through

"Each open cell is a node, with edges to its open neighbours. All moves cost the same, so BFS gives the fewest
moves. I'll mark cells visited as I queue them, so each cell is queued once. That's O(rows × cols) time and space.
I'll test start equals goal, an unreachable goal and a grid with one cell."

## Interview questions

These answers were run on Python 3.15.2. Dijkstra and the cycle check were also compared with a brute force and
with `graphlib` on 500 random graphs.

**Q: Edges A→C cost 5, A→B 1 and B→C 1. What does BFS give for A to C?**
The wrong answer. BFS found C in 1 edge, so taking the cost along the path it found gave 5, while the cheapest
path, A→B→C, costs 2. Dijkstra's algorithm, which always expands the cheapest node next from a heap, gave 2.
Use BFS for the fewest **edges**, and Dijkstra for the lowest **cost** with non-negative weights.

**Q: Why isn't a visited set enough to detect a cycle in a directed graph?**
Because reaching a node twice doesn't mean there's a loop. In the diamond A→B, A→C, B→D, C→D, a DFS that reported
"seen before" as a cycle returned `True`, although the graph has none. Use three colours: white (unvisited), grey
(on the current path) and black (finished). Only an edge to a **grey** node is a cycle. That returned `False` for
the diamond and `True` for A→B→C→A, and agreed with `graphlib` on every random graph.

**Q: How do you check whether a graph can be split into two groups with no edge inside a group?**
Colour it by BFS: give the start side 0, each neighbour the other side, and fail if an edge joins two nodes of the
same side. A triangle returned `False` and a square `True`: a graph is bipartite exactly when it has no odd-length
cycle. Start a BFS from every uncoloured node, because the graph may be disconnected.

**Q: Why does checking each node against its children fail to validate a binary search tree?**
The rule applies to whole subtrees. In a tree with root 5, left child 1 and right child 6, where 6 has a left child
4, every parent-child pair looks right, so the local check returned `True`. But 4 is in the root's right subtree
and smaller than 5. Pass down the allowed range instead, `(low, high)`, narrowing it at each step: that returned
`False`. An in-order traversal that checks values are strictly increasing works too.

**Q: Several cells start a spread at the same time. How do you find when it reaches everything?**
**Multi-source BFS:** put every starting cell in the queue at time 0, then run one BFS. In the "rotting oranges"
grid `[[2, 1, 1], [1, 1, 0], [0, 1, 1]]`, it took 4 minutes, and a grid with an unreachable fresh orange returned
-1. Running a separate BFS from each source would cost O(sources × cells) instead of O(cells).

**Q: How do you return a tree's values level by level?**
BFS, but process the queue one level at a time: read `len(queue)` before the inner loop, and pop exactly that many
nodes. For root 3 with children 9 and 20, and 20 with children 15 and 7, it gave `[[3], [9, 20], [15, 7]]`. The
same loop gives the right side view (the last node of each level) and zigzag order (reverse every other level).

## Practise it

**Practice:** Count the islands in a grid of `1` (land) and `0` (water), where land connects up, down, left and
right. Write it once with recursive DFS and once with BFS. Say which one fails on a 1,000 × 1,000 grid of all land,
and why.

## References
- [`collections.deque`](https://docs.python.org/3/library/collections.html#collections.deque)
- [`sys.getrecursionlimit` and `sys.setrecursionlimit`](https://docs.python.org/3/library/sys.html#sys.setrecursionlimit)
- [`graphlib.TopologicalSorter`](https://docs.python.org/3/library/graphlib.html)
