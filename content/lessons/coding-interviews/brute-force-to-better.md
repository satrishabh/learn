**Baseline:** Python 3.15 for the example; the ideas work in any language. **Prerequisites:** step 1,
clarifying the problem.

## What interviewers check

Most interviewers would rather see a correct slow solution, then a better one, than a clever answer that you can't
explain. They check that you:

- state a **baseline** quickly and give its time and space cost;
- use the **constraints** to decide whether the baseline is good enough;
- find the **repeated work** and remove it with a data structure, giving a reason;
- name the **trade-off**: usually memory spent to save time.

## Start with a baseline

The brute force is the solution that follows straight from the definition: try every pair, every range, every
subset. Say it in one or two sentences, with its cost, even if you won't code it: "The baseline checks every pair:
O(n²) time, O(1) extra space."

The baseline does three jobs. It shows you understand the problem. It gives you something to test a faster
version against. And sometimes it is the answer: if n is at most 1,000, O(n²) is a million steps, which is fine.

## Use the constraints

Pure Python runs on the order of millions of simple steps per second, so a rough guide is:

| Largest n | Usually fine | Too slow |
|---|---|---|
| About 20 | O(2^n), trying every subset | O(n!) |
| About 10^3 | O(n²) | O(n³) |
| About 10^5 to 10^6 | O(n log n), O(n) | O(n²) |
| Above 10^7, or a stream | O(n) with little memory, O(log n) | Holding everything in memory |

Treat these as estimates, not rules. If the baseline fits the limits, say so and spend your time on correctness.

## Find the repeated work

Look at the inner loop and ask what it recomputes. The common removals:

| Repeated work | Replace with | Cost |
|---|---|---|
| "Have I seen this value?" by scanning a list | A set or dict: O(1) average lookup | O(n) extra memory |
| Summing the same range again and again | Prefix sums: any range sum in O(1) | O(n) memory, built once |
| Searching a sorted list item by item | Binary search: O(log n) | Needs sorted input |
| Solving the same subproblem again | Memoisation (step 8) | Memory for each stored answer |

Say the reason aloud: "the inner loop asks whether `target - x` appeared earlier, and a dict answers that in O(1)".
That sentence earns more credit than "I'll use a hash map".

## Weak and strong answers

**Prompt:** "Return the indices of two numbers in an unsorted list that add up to `target`."

**Weak:** "I'll use a hash map." The answer is right, but the interviewer can't tell whether you know why.

**Strong:** "The baseline tries every pair: O(n²) time, O(1) space. With n up to 10^5, that's about 5 × 10^9
pair checks, too slow. For each number the inner loop is really asking whether its complement appeared earlier.
A dict from value to index answers that in O(1) on average, so one pass is O(n) time, at the cost of O(n)
memory. I'd keep the first index of each value, so duplicates like `[5, 5]` with target 10 still work."

## Worked example

Both versions count their checks, so you can see the difference. Save as `pair_sum.py`.

```python
import random


def two_sum_brute(nums, target):
    """Baseline: try every pair. O(n^2) time, O(1) extra space."""
    checks = 0
    for i in range(len(nums)):
        for j in range(i + 1, len(nums)):
            checks += 1
            if nums[i] + nums[j] == target:
                return (i, j), checks
    return None, checks


def two_sum_seen(nums, target):
    """Better: remember each value's index. O(n) time, O(n) extra space."""
    seen = {}                            # value -> index of an earlier item
    checks = 0
    for j, value in enumerate(nums):
        checks += 1
        i = seen.get(target - value)     # the repeated work, now one dict lookup
        if i is not None:
            return (i, j), checks
        seen.setdefault(value, j)        # keep the first index for duplicates
    return None, checks


print(two_sum_brute([3, 9, 4, 6], 10), two_sum_seen([3, 9, 4, 6], 10))
print(two_sum_brute([5, 5], 10), two_sum_seen([5, 5], 10))

worst = list(range(2000))                # no pair sums to -1
print("brute checks:", two_sum_brute(worst, -1)[1], " seen checks:", two_sum_seen(worst, -1)[1])

rng = random.Random(1)
for _ in range(1000):
    nums = [rng.randint(-5, 5) for _ in range(rng.randint(0, 8))]
    target = rng.randint(-10, 10)
    pair = two_sum_seen(nums, target)[0]
    assert (pair is None) == (two_sum_brute(nums, target)[0] is None)
    assert pair is None or nums[pair[0]] + nums[pair[1]] == target
print("1000 random cases agree")
```

Run `python pair_sum.py`. Expected output:

```text
((2, 3), 6) ((2, 3), 4)
((0, 1), 1) ((0, 1), 2)
brute checks: 1999000  seen checks: 2000
1000 random cases agree
```

With 2,000 items and no answer, the baseline makes n(n − 1)/2 = 1,999,000 checks and the dict version makes 2,000.
The random test uses the baseline as a reference, which is its third job. It checks that both find a pair in the
same cases, not that they return the same pair, because several pairs may be valid.

## Traps

- **Optimising before the baseline is clear.** You lose the reference and often the interviewer.
- **Naming a structure without the reason.** Say which repeated question it answers.
- **Forgetting the memory cost.** O(n) extra space may matter for a stream or a huge input.
- **Breaking an edge case while optimising.** Here, inserting a value before checking it would let one item pair
  with itself.

## Interview questions

These answers were run on Python 3.15.2 on a laptop, and each faster solution was checked against its brute force
on 1,000 random inputs. Times will differ on your machine; the ratios are what matter.

**Q: How fast is "millions of steps per second", really?**
A plain loop of 10,000,000 additions took 1.27 s here, about 8 million simple steps a second. So an O(n²) answer
with n = 10^5 (about 5 × 10^9 steps) would take roughly ten minutes, while O(n log n) for the same n is well under
a second. Doing this arithmetic aloud is how you decide whether the baseline is good enough.

**Q: 1,000 range-sum queries over 100,000 numbers. What's the better approach?**
Prefix sums: build `pre = [0, *accumulate(nums)]` once in O(n), then each sum `nums[a:b]` is `pre[b] - pre[a]`,
O(1). Summing slices of 50,000 items per query took 557 ms; prefix sums took 3.6 ms, including building the array,
with identical results. The trade is O(n) extra memory, and the array must not change between queries.

**Q: How do you find the longest run of consecutive integers in an unsorted list in O(n)?**
Put the numbers in a set, and start counting only at an `x` whose `x - 1` is **not** in the set, so each run is
walked once from its start. `[100, 4, 200, 1, 3, 2]` gave 4 (`1, 2, 3, 4`). On 100,000 shuffled numbers forming one
run, the inner loop took 99,999 steps in total. Counting from every `x` would be O(n²). Sorting first is O(n log n)
and also fine; say which you chose and why.

**Q: How do you compute the product of every element except itself, without division?**
Two passes: fill each slot with the product of everything to its left, then multiply in the product of everything
to its right. `[1, 2, 3, 4]` gave `[24, 12, 8, 6]`. Zeros are the reason not to divide: `[0, 2, 3]` gave
`[6, 0, 0]` and `[0, 0, 3]` gave `[0, 0, 0]`, where "total product ÷ element" divides by zero.

**Q: What is the largest sum of a contiguous subarray?**
Kadane's algorithm: keep the best sum ending here, `cur = max(x, cur + x)`, and the best seen so far. O(n) instead
of O(n²). `[-2, 1, -3, 4, -1, 2, 1, -5, 4]` gave 6 (`4, -1, 2, 1`). With all negatives, `[-3, -1, -2]` gave -1:
start `best` from the first element, not from 0, unless the problem allows an empty subarray.

**Q: How much does caching save in a recursive solution?**
Plain recursive `fib(30)` made 2,692,537 calls for the answer 832,040, because it solves the same subproblems again
and again. With `@functools.cache` it made 31 calls, one per distinct `n`. That's the memoisation row of the table
above: memory for one stored answer per subproblem buys an exponential-to-linear drop in time (step 8).

## Practise it

**Practice:** Solve "does any value appear twice within the list?" twice: first by comparing every pair, then with a
set. For each, state the time and space cost. Then solve "sum of `nums[i:j]` for many `(i, j)` queries" with prefix
sums, and explain what the brute force repeats.

## References
- [Mapping types: `dict`](https://docs.python.org/3/library/stdtypes.html#typesmapping)
- [`bisect`: binary search on sorted lists](https://docs.python.org/3/library/bisect.html)
- [Time complexity of Python's built-in operations](https://wiki.python.org/python/language/TimeComplexity.html)
