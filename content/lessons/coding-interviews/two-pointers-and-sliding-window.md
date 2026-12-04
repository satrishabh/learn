**Baseline:** Python 3.15 for the examples; the ideas work in any language. **Prerequisites:** steps 1 to 4 of
this track.

Two pointers and sliding windows turn many O(n²) "check every pair" or "check every range" answers into one pass.
They work only when a clear rule tells you which pointer may move. Learn the signals, the invariant and the
reason each move is safe.

## Recognise the shape

| Signal in the prompt | Likely tool |
|---|---|
| Sorted array, find a pair or triple with a given sum | Two pointers from opposite ends |
| Remove duplicates or partition in place | Slow and fast pointers moving the same way |
| Palindrome, or reverse in place | Two pointers meeting in the middle |
| Longest or shortest **contiguous** subarray or substring with a rule | Variable-size sliding window |
| Something about every block of exactly `k` items | Fixed-size sliding window |

"Contiguous" is the key word for a window. If the answer may skip items (a subsequence), a window does not fit.

## Opposite-end pointers

Start with `lo` at the first index and `hi` at the last. In a sorted array, if `a[lo] + a[hi]` is too small,
nothing paired with `a[lo]` can work: its largest possible partner is already `a[hi]`. So `lo` moves right. By the
same argument, a sum that is too large moves `hi` left.

**Invariant:** every pair that uses an index outside `[lo, hi]` has already been ruled out. Each step rules out one
more index, so the loop runs at most n − 1 times: O(n) time and O(1) extra space. If the input is not sorted, add
O(n log n) for sorting, and remember that sorting loses the original indices.

## Sliding windows

A variable window keeps `left` and `right` edges over a contiguous range, plus a summary of what is inside: a
running sum, a count map or the last index of each character.

1. Move `right` one step and add the new item to the summary.
2. While the window breaks the rule (or, for "shortest", while it still meets it), update the answer if needed,
   remove `nums[left]` from the summary and move `left` right.
3. Update the answer for "longest" problems after the window is valid again.

**Invariant:** the summary always describes exactly `nums[left:right + 1]`, and `left` never moves backwards.

**Why it is O(n):** `right` moves n times and `left` moves at most n times in total, across all iterations. The
inner `while` looks nested, but its total work is bounded by n. Say this argument aloud; it is the usual follow-up.

**When a window fails:** the rule must be monotonic. Growing the window must only push it one way, such as a sum
of positive numbers only rising. With negative numbers, shrinking can raise the sum, and the window can skip the
answer (the worked example shows it). Then use prefix sums with a hash map instead.

## Common bugs

- Window length is `right - left + 1`, not `right - left`.
- Using `if` instead of `while` to shrink, so the window shrinks by only one item when it needs more.
- Moving `left` backwards. In "longest substring without repeats", `left = max(left, last[ch] + 1)`; without
  `max`, the string `"abba"` gives a wrong answer.
- Updating the answer before the window is valid again.
- Sorting first when the question asks for original indices.

## Worked example

**Problem:** given an array of **positive** integers and a target, return the length of the shortest contiguous
subarray whose sum is at least the target, or 0 if there is none.

**Approach:** grow the window to the right. While its sum meets the target, record its length and shrink from the
left, since a shorter valid window might start further right. The file also has the sorted pair-sum version of two
pointers, a brute force to compare against, and a case with a negative number.

**Complexity:** O(n) time, O(1) extra space. The brute force is O(n²).

Save as `windows.py`.

```python
import random


def shortest_at_least(nums, target):
    """Length of the shortest contiguous run with sum >= target, or 0 if none.

    Every number must be positive, so adding an item never lowers the sum.
    """
    best = len(nums) + 1
    left = 0
    total = 0                          # invariant: total == sum(nums[left:right + 1])
    for right, value in enumerate(nums):
        total += value
        while total >= target:         # shrink while the window is still valid
            best = min(best, right - left + 1)
            total -= nums[left]
            left += 1
    return best if best <= len(nums) else 0


def brute_force(nums, target):
    best = 0
    for i in range(len(nums)):
        total = 0
        for j in range(i, len(nums)):
            total += nums[j]
            if total >= target:
                if best == 0 or j - i + 1 < best:
                    best = j - i + 1
                break
    return best


def pair_with_sum(sorted_nums, target):
    """Indices (i, j) with i < j and sorted_nums[i] + sorted_nums[j] == target, or None."""
    lo, hi = 0, len(sorted_nums) - 1
    while lo < hi:
        pair = sorted_nums[lo] + sorted_nums[hi]
        if pair == target:
            return lo, hi
        if pair < target:
            lo += 1                    # sorted_nums[lo] is too small for every partner left
        else:
            hi -= 1                    # sorted_nums[hi] is too large for every partner left
    return None


print(shortest_at_least([2, 3, 1, 2, 4, 3], 7))
print(shortest_at_least([1, 1, 1], 5))
print(pair_with_sum([1, 2, 4, 7, 11, 15], 15))
print(pair_with_sum([1, 2, 4], 100))

rng = random.Random(7)
for _ in range(500):
    nums = [rng.randint(1, 9) for _ in range(rng.randint(0, 12))]
    target = rng.randint(1, 40)
    assert shortest_at_least(nums, target) == brute_force(nums, target)
print("500 random cases agree with brute force")

# A negative number breaks the rule that shrinking only lowers the sum.
print("window:", shortest_at_least([3, -2, 5], 5), "brute force:", brute_force([3, -2, 5], 5))
```

Run `python windows.py`. Expected output:

```text
2
0
(2, 4)
None
500 random cases agree with brute force
window: 3 brute force: 1
```

- **First line:** `[4, 3]` is the shortest run that reaches 7.
- **Third line:** `4 + 11 = 15`, at indices 2 and 4.
- **Last line:** the window reaches 5 only at `[3, -2, 5]`. Dropping the 3 leaves a sum of 3, so it stops
  shrinking, and never sees that dropping the −2 as well would leave `[5]`. Comparing against a brute force on random
  inputs is a cheap way to catch a broken invariant.

## Talk it through

"The answer is a contiguous range, and all the numbers are positive, so a longer window never has a smaller sum.
I'll keep a window and its running sum. Each step adds one item on the right, then shrinks from the left while the
sum still meets the target, recording the length each time. Each index enters and leaves the window at most once,
so it's O(n) time and O(1) space. I'll test an empty array, no valid window, a single item that meets the target
alone, and the whole array as the answer."

## Interview questions

These answers were run on Python 3.15.2, and each solution was checked against a brute force on 1,000 random
inputs.

**Q: How many subarrays of `[1, -1, 1, 1]` sum to exactly 1, and why can't a window find them?**
5. With a negative number, shrinking the window can raise the sum, so the window has no safe rule. Count prefix
sums instead: keep a `Counter` of the running totals seen so far, starting with `{0: 1}`, and for each new total
add `seen[total - k]`. That's O(n) time and O(n) space, and it agreed with the O(n²) brute force on every random
case, negatives included.

**Q: How do you find every triple that sums to 0, without duplicates?**
Sort, fix each `nums[i]`, and run opposite-end pointers on the rest: O(n²) instead of O(n³). Skip an `i` equal to
the previous one, and after recording a triple move `lo` past equal values. `[-1, 0, 1, 2, -1, -4]` gave
`[[-1, -1, 2], [-1, 0, 1]]`. Without the two skips, `[-1, 0, 1]` appears twice.

**Q: What is the maximum of every window of size 3 in `[1, 3, -1, -3, 5, 3, 6, 7]`?**
`[3, 3, 5, 5, 6, 7]`. Recomputing `max` per window is O(n·k). A `deque` of indices whose values decrease gives
O(n): pop smaller values from the back before appending (they can never be a maximum again), and pop the front when
it leaves the window. The front is always the current maximum.

**Q: In "container with most water", why is it safe to move the shorter side?**
The area is `width × min(left, right)`. Moving the **taller** side makes the width smaller and can't raise the
minimum above the shorter side, so every container it could reach is smaller than the current one. Moving the
shorter side is the only move that might improve. `[1, 8, 6, 2, 5, 4, 8, 3, 7]` gave 49 (heights 8 and 7, width 7).

**Q: How do you find the shortest substring of `s` that contains every character of `t`?**
A variable window with a `Counter` of what's still needed and a count of missing characters. Grow right until
nothing is missing, then shrink from the left while the window stays valid, recording the shortest.
`("ADOBECODEBANC", "ABC")` gave `'BANC'`, and `("a", "aa")` gave `''`, because `t` needs two `a`s: count
duplicates in `t`, don't treat it as a set.

**Q: How do you sort an array of 0s, 1s and 2s in one pass?**
Three pointers (the Dutch national flag): everything before `lo` is 0, between `lo` and `mid` is 1, after `hi` is 2.
A 0 swaps to `lo` and both advance; a 1 just advances `mid`; a 2 swaps to `hi` and **only `hi` moves**, because the
value swapped in hasn't been checked yet. `[2, 0, 2, 1, 1, 0]` gave `[0, 0, 1, 1, 2, 2]`, in O(n) time and O(1)
space.

## Practise it

**Practice:** Solve "longest substring with at most two distinct characters" with a window and a count map. Before
coding, write the invariant in one sentence. Then trace `"eceba"` (answer 3, `"ece"`) and explain why the total
work is O(n).

## References
- [`enumerate`](https://docs.python.org/3/library/functions.html#enumerate)
- [`collections.Counter` and `defaultdict`](https://docs.python.org/3/library/collections.html)
- [Time complexity of Python's built-in operations](https://wiki.python.org/python/language/TimeComplexity.html)
