**Baseline:** Python 3.15 for the example; the ideas work in any language. **Prerequisites:** steps 1 and
2: a clear contract and a baseline.

## What interviewers check

Interviewers don't want a list of pattern names. They check that you can read the **shape** of a problem, pick a
technique for a reason, and state the **invariant**: the fact that stays true after every step and makes the
answer correct. A candidate who says "sliding window" and can't say what the window holds is guessing.

## Signals in the prompt

| Signal | Likely technique | Invariant to state | Depth |
|---|---|---|---|
| "Seen before?", counts, pairs with a sum, grouping | Hash map or set | The map holds exactly the items processed so far | Below |
| Nesting, matching brackets, undo, "most recent" | Stack | The stack holds unfinished items, newest on top | Below |
| "Next greater", "days until warmer" | Monotonic stack | Items still waiting, in non-increasing order | Below |
| Sorted array, pair or triple with a target | Two pointers | Pairs outside `[lo, hi]` are ruled out | Step 5 |
| Longest or shortest **contiguous** run with a rule | Sliding window | The summary describes exactly the window | Step 5 |
| Grid, network, dependencies, "fewest steps" | BFS or DFS | Each node is visited once, marked on discovery | Step 6 |
| "k largest", "next cheapest", merge sorted lists | Heap | The top is the smallest item not yet taken | Step 7 |
| Sorted input, or a yes/no answer that flips once | Binary search | The answer stays inside `[lo, hi]` | Step 7 |
| "How many ways", "fewest", "longest", with choices | Dynamic programming | Each state's answer is final once stored | Step 8 |

Two cheap tests help. **Is the answer contiguous?** If not, a window won't fit. **Is the input sorted, or can I
sort it?** If so, two pointers and binary search are available, but sorting loses the original indices.

## A structure for choosing out loud

1. **Name the signal:** "the answer is a contiguous range" or "we keep asking whether we've seen X".
2. **Propose a technique** and say what it replaces in the baseline.
3. **State the invariant** in one sentence.
4. **Give the cost** before coding.

If you can't state the invariant, the pattern probably doesn't fit. Go back to the baseline and look for the
repeated work instead.

### Weak and strong answers

**Prompt:** "For each day's temperature, how many days until a warmer one?"

**Weak:** "This is a stack problem." There is no reason, no invariant and no cost.

**Strong:** "The baseline scans forward from each day: O(n²). The repeated work is rescanning days that are already
waiting for a warmer day. I'll keep a stack of the indices still waiting. Their temperatures never rise from
bottom to top, because a warmer day would have resolved the cooler ones below it. Each new day pops every cooler
day and records the gap. Each index is pushed and popped at most once, so it's O(n) time and O(n) space."

## Worked example

The two patterns that steps 5 to 8 don't cover, hash maps and stacks, in one file. Save as `patterns.py`.

```python
from collections import Counter

PAIRS = {")": "(", "]": "[", "}": "{"}


def is_balanced(text):
    """Stack. Invariant: the stack holds the openers not yet closed, innermost on top."""
    stack = []
    for ch in text:
        if ch in "([{":
            stack.append(ch)
        elif ch in PAIRS:
            if not stack or stack.pop() != PAIRS[ch]:
                return False             # closer with no opener, or the wrong opener
    return not stack                     # an opener left over is also unbalanced


def daily_wait(temps):
    """Monotonic stack: days to wait for a warmer day, 0 if none.
    Invariant: the stack holds indices still waiting, with temperatures that never rise
    from bottom to top."""
    wait = [0] * len(temps)
    stack = []
    for day, t in enumerate(temps):
        while stack and temps[stack[-1]] < t:
            earlier = stack.pop()
            wait[earlier] = day - earlier
        stack.append(day)
    return wait


def first_unique(text):
    """Hash map. Count once, then scan in the original order."""
    counts = Counter(text)
    return next((i for i, ch in enumerate(text) if counts[ch] == 1), -1)


for case in ["([]{})", "([)]", "((", ""]:
    print(repr(case), is_balanced(case))
print(daily_wait([30, 32, 31, 29, 35, 28]))
print(first_unique("swiss"), first_unique("aabb"))
```

Run `python patterns.py`. Expected output:

```text
'([]{})' True
'([)]' False
'((' False
'' True
[1, 3, 2, 1, 0, 0]
1 -1
```

- `"([)]"` fails because `)` arrives while `[` is on top: the invariant says the innermost open bracket must close
  first.
- `"(("` fails only at the end, which is why the function returns `not stack` rather than `True`.
- In `daily_wait`, day 4 (35°) pops days 3, 2 and 1 in one step. The `while` loop looks nested, but each index is
  popped once in total, so the whole function is O(n).
- `first_unique` makes two passes, O(n) time, and the counter holds one entry per distinct character.

## Traps

- **Pattern-matching on keywords.** "Subarray" suggests a window, but negative numbers break the window's rule
  (step 5 shows why).
- **Sorting when the output needs original positions.**
- **A stack with no invariant**, so you can't say why a pop is safe.
- **Forgetting the leftovers:** unclosed brackets, or days still waiting when the loop ends.

## Interview questions

Each answer was run in Python 3.15.2. Every solution matched a brute force on 1,000 random inputs, except the min
stack, which was checked against a plain list over 300 random sequences of pushes and pops.

**Q: Count subarrays that sum to `k` when the numbers can be negative.**
Use prefix sums and a hash map, not a sliding window. A subarray `i..j` sums to `k` when `prefix[j] - prefix[i] ==
k`. Keep a count of every prefix sum seen so far, starting with `{0: 1}`, and add `seen[s - k]` at each step: O(n)
time and space. On `[1, -1, 1, 1]` with `k = 2`, it gave 2, as the brute force did. A shrink-when-too-big window
gave 1, because with negative numbers, shrinking the window doesn't always lower the sum. On
`[3, 4, -7, 1, 3, 3, 1, -4]` with `k = 7`, it gave 2 against the correct 4.

**Q: Two-sum with a hash map: why check before you insert?**
So an element can't pair with itself. Checking `target - x` against the indices seen **so far** gave `(1, 2)` for
`[3, 2, 4]` and target 6, and `(0, 1)` for `[3, 3]`. Filling the map with every element first and then scanning
returned `(0, 0)` for `[3, 2, 4]`: the 3 paired with itself.

**Q: Largest rectangle in a histogram. What does the stack hold, and when do you compute an area?**
Indices of bars with heights that never fall from bottom to top. When a lower bar arrives, each taller bar popped has
found its right edge, and the new top of the stack is its left edge, so its widest rectangle is known at that
moment. Appending a height-0 sentinel flushes the stack at the end. `[2, 1, 5, 6, 2, 3]` gives 10 (heights 5 and 6,
width 2). Each index is pushed and popped once, so it's O(n), against the O(n²) brute force over every range.

**Q: Next greater element when the array is circular?**
Run the monotonic stack over the array twice (`i` from 0 to `2n - 1`, reading `a[i % n]`), but push indices only on
the first pass. The second pass resolves elements whose greater value wraps around. `[1, 2, 1]` gives `[2, -1, 2]`:
the last 1 finds the 2 at the start. It stays O(n).

**Q: Design a stack with `push`, `pop` and `min`, all O(1).**
Store each element with the minimum of the stack up to and including it: push `(x, min(x, previous_min))`. The top
pair always holds the current minimum, and popping restores the previous one for free. It costs O(n) extra space; a
second stack that only records new minimums saves space when minimums change rarely.

**Q: Longest run of consecutive integers in O(n), without sorting?**
Put the numbers in a set, and start counting only from a number whose predecessor `x - 1` isn't in the set. Then
each run is walked once, from its start. `[100, 4, 200, 1, 3, 2]` gives 4. On `0..9,999`, the walk took 9,999 steps;
without the start check, starting a walk from every number took 49,995,000, which is O(n²).

## Practise it

**Practice:** For each prompt, name the signal, the technique and the invariant in one sentence each, without
coding: (1) group words that are anagrams of each other; (2) remove adjacent duplicate letters repeatedly, so
`"abbaca"` becomes `"ca"`; (3) find the fewest moves for a knight between two squares. Then code (2) with a stack
and trace `"abbaca"`.

## References
- [Using lists as stacks](https://docs.python.org/3/tutorial/datastructures.html#using-lists-as-stacks)
- [`collections.Counter` and `deque`](https://docs.python.org/3/library/collections.html)
- [Time complexity of Python's built-in operations](https://wiki.python.org/python/language/TimeComplexity.html)
