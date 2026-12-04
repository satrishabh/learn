**Baseline:** Python 3.15 for the example; the ideas work in any language. **Prerequisites:** steps 1 to
3 of this track.

## What interviewers check

Finishing the code is about two thirds of the round. In the last part, interviewers check that you:

- **test without being asked**, choosing cases that could actually break the code;
- **trace** the code line by line, rather than rereading it and saying "looks right";
- **debug calmly and out loud** when a case fails;
- give the **time and space cost** with a reason, not a guess.

A candidate who finds and fixes their own bug often scores better than one whose code was right but untested.

## Choose test cases on purpose

Test in this order, and say why you chose each case:

1. **An ordinary case** from the prompt, to show the main path works.
2. **The tricky branch:** duplicates, ties, negatives, or a value equal to a boundary.
3. **Boundaries:** empty input, one item, all items equal, the largest allowed size.
4. **The "no answer" case** you agreed in step 1.

Then **trace** one case by hand. Keep a small table of the variables after each loop step. Off-by-one errors and
wrong start values show up there, not in a quick reread.

## Explain the cost

Answer two questions, in terms of the input size:

- **Time:** which operation repeats, and how many times? "One pass, constant work per item: O(n)."
- **Space:** what extra memory do you allocate, apart from the input? A dict of seen values is O(n). A few
  variables are O(1).

Know the hidden costs in your language. In Python, `sorted` is O(n log n) and builds a new list. A slice
`nums[1:]` copies. `x in some_list` is O(n), while `x in some_set` is O(1) on average. Recursion uses a stack frame
per call, and the default recursion limit is 1,000.

## Weak and strong answers

**Weak:** "I think it works. It's O(n)." Then silence.

**Strong:** "Let me test it. The ordinary case `[4, 9, 7]` gives 7. Now duplicates of the maximum, `[9, 9, 7]`. The
sort gives `[7, 9, 9]`, and index −2 is 9. That's wrong: we agreed the runner-up must be strictly smaller. And a
one-item list would raise `IndexError`. I'll switch to one pass that tracks the largest and the second largest,
and skips values equal to the largest. That's O(n) time and O(1) extra space, better than the sort's O(n log n)
time and O(n) space."

## Worked example

**Prompt:** return the largest value strictly below the maximum, or `None` if there isn't one. The file runs the
same table of tests against a first attempt and a fixed version. Save as `second.py`.

```python
def second_largest_v1(nums):
    """First attempt: sort and take the second from the end."""
    return sorted(nums)[-2]


def second_largest(nums):
    """Largest value strictly below the maximum, or None if there is no such value.
    One pass: O(n) time, O(1) extra space."""
    first = second = None
    for x in nums:
        if first is None or x > first:
            first, second = x, first     # the old maximum becomes the runner-up
        elif x != first and (second is None or x > second):
            second = x
    return second


tests = [
    ([4, 9, 7], 7),          # ordinary input
    ([9, 9, 7], 7),          # duplicate maximum: the tricky branch
    ([-3, -8], -8),          # negatives: no hidden "0" start value
    ([5], None),             # boundary: one item
    ([], None),              # boundary: empty
    ([2, 2], None),          # all equal
]

for name, fn in [("v1", second_largest_v1), ("fixed", second_largest)]:
    failures = []
    for nums, expected in tests:
        try:
            got = fn(nums)
        except IndexError:
            got = "IndexError"
        if got != expected:
            failures.append(f"{nums} -> {got}, expected {expected}")
    print(name, "passed", len(tests) - len(failures), "of", len(tests))
    for line in failures:
        print("  ", line)
```

Run `python second.py`. Expected output:

```text
v1 passed 2 of 6
   [9, 9, 7] -> 9, expected 7
   [5] -> IndexError, expected None
   [] -> IndexError, expected None
   [2, 2] -> 2, expected None
fixed passed 6 of 6
```

The first attempt passes the ordinary case and the negatives, so it looks fine until the tricky branch and the
boundaries run. The negative case guards against another common bug: starting `first` and `second` at `0`, which
would return 0 for `[-3, -8]`. Starting at `None` avoids it.

### Trace the fix

For `[9, 9, 7]`:

| Step | `x` | `first` | `second` | Branch |
|---|---|---|---|---|
| 1 | 9 | 9 | `None` | new maximum |
| 2 | 9 | 9 | `None` | equal to the maximum: skipped |
| 3 | 7 | 9 | 7 | new runner-up |

## Traps

- **Testing only the example from the prompt.** It was chosen to be easy.
- **Changing code silently.** Say the failing case, the cause and the fix, then rerun the trace.
- **"It's O(n)" without a reason.** Name the repeated operation.
- **Forgetting hidden costs:** `sorted`, slicing and `in` on a list inside a loop.
- **Mixing up auxiliary space and input space.** Say which one you mean.

## Interview questions

Each answer was run in Python 3.15.2; the timings come from one Windows laptop.

**Q: How do you test beyond hand-picked cases, if you have a few minutes?**
Write a brute force that is obviously correct, run both on many small random inputs, and stop at the first
disagreement. Start with the smallest sizes, so the failure is easy to read. A `second_largest` missing the
`x != first` check passed the lesson's ordinary case, but the random test failed on `[3, 3]` after 404 inputs: it
returned 3, and the brute force returned `None`. Small value ranges (here 0 to 3) produce duplicates and ties
quickly, which is where the bugs are.

**Q: Your loop is O(n), so why does the solution time out?**
Look for a hidden loop inside it. Checking 10,000 numbers with `q in data` against a 20,000-item list took 3,469 ms;
the same checks against a set took 0.68 ms. `in` on a list scans it, so the "O(n)" loop was O(n × m). Build the set
once before the loop, and say so when you give the complexity.

**Q: A recursive solution works on the examples. What can still fail?**
The depth. `sys.getrecursionlimit()` is 1,000 by default. A function recursing once per item ran with 999 nested
calls and raised `RecursionError` at 1,000, because the calling frames count too. If the input can be long, say
so, then use a loop or an explicit stack, rather than raising the limit and hoping the native stack holds.

**Q: What's the space cost of recursing on `nums[1:]`?**
More than it looks. Each slice copies the rest of the list. For 900 items, the slices copied 404,550 elements in
total (899 + 898 + … + 1), so the time is O(n²), not O(n). Pass an index instead (`rsum(nums, i + 1)`), and the
copying disappears. The recursion depth stays O(n) either way.

**Q: Your test asserts `total == 0.3` and fails. Is the code wrong?**
Probably not. `0.1 + 0.2` is `0.30000000000000004` in binary floating point, so `0.1 + 0.2 == 0.3` is `False`.
Compare floats with a tolerance: `math.isclose(0.1 + 0.2, 0.3)` is `True`. For money, ask whether to use integers
of the smallest unit, or `decimal.Decimal`.

**Q: Each test passes alone, but the second fails when they run together. What do you suspect?**
State shared between calls. A mutable default argument is the classic case: with `def add_tag(tag, tags=[])`,
`add_tag("a")` and then `add_tag("b")` both returned the same list, holding `['a', 'b']`. Python evaluates the
default once, when the function is defined. Use `tags=None` and create the list inside, and the calls returned
`['a']` and `['b']`. Caches and module-level variables cause the same symptom.

## Practise it

**Practice:** Write a function that merges two sorted lists into one sorted list. Before running it, write five
test cases: an ordinary one, one with duplicates across the lists, one with an empty list, one where every item of
one list is smaller, and one with negatives. Trace one by hand in a table, then explain the time and space cost in
two sentences.

## References
- [The `assert` statement](https://docs.python.org/3/reference/simple_stmts.html#the-assert-statement)
- [`unittest`: unit testing framework](https://docs.python.org/3/library/unittest.html)
- [Time complexity of Python's built-in operations](https://wiki.python.org/python/language/TimeComplexity.html)
