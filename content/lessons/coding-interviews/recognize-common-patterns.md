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

## Practise it

**Practice:** For each prompt, name the signal, the technique and the invariant in one sentence each, without
coding: (1) group words that are anagrams of each other; (2) remove adjacent duplicate letters repeatedly, so
`"abbaca"` becomes `"ca"`; (3) find the fewest moves for a knight between two squares. Then code (2) with a stack
and trace `"abbaca"`.

## References
- [Using lists as stacks](https://docs.python.org/3/tutorial/datastructures.html#using-lists-as-stacks)
- [`collections.Counter` and `deque`](https://docs.python.org/3/library/collections.html)
- [Time complexity of Python's built-in operations](https://wiki.python.org/python/language/TimeComplexity.html)
