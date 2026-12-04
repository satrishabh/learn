**Baseline:** Python 3.15 for the examples; the ideas work in any language. **Prerequisites:** steps 1 to 4 of
this track.

Three tools cover a large share of "medium" interview problems. A **heap** gives you the smallest item fast. A
**sort and sweep** handles intervals. **Binary search** finds a boundary in O(log n) steps, and not only in sorted
arrays: it can also search the range of possible answers.

## Heaps

A binary heap keeps the smallest item at the top. Pushing and popping cost O(log n); reading the top costs O(1).
Building a heap from a list with `heapify` is O(n). Python's `heapq` works on a plain list and is a **min-heap**.

**Signals:** "the k largest", "the k closest", "the next event", "merge k sorted lists", "a running median",
"always process the cheapest next" (Dijkstra's shortest path with weights).

- **Top k of n:** keep a min-heap of at most k items and pop when it grows past k. The top is the weakest of the
  best k so far. That costs O(n log k) time and O(k) space, better than sorting everything when k is small.
- **Max-heap:** Python 3.14 added `heappush_max`, `heappop_max` and related functions. On older versions, or in an
  interview where you want to be safe, push negated keys.
- **Ties:** heaps compare whole items. For `(priority, item)` tuples, equal priorities fall through to comparing
  the items, which fails if they can't be compared. Push `(priority, counter, item)` with a rising counter.
- **Iterating a heap** does not give sorted order. Only the top is guaranteed.

## Intervals

**Signals:** meetings, bookings, time ranges, "merge", "overlap", "how many at once".

Sort by start, then sweep left to right, comparing each interval with the latest one you kept. Two intervals
overlap when each starts before the other ends. **Ask whether the ends are inclusive.** If `[1, 3]` and `[3, 5]`
are meetings, one room can hold both; if they are closed ranges of integers, they share 3.

For "how many rooms" or "most at the same time", combine a sort with a heap of end times. The heap's top is the
room that frees up first. If it is free when the next meeting starts, reuse it; otherwise open a new room.

**Invariant:** after each step, the heap holds one end time per room needed so far, and its size never needs to
shrink. Sorting costs O(n log n) and each heap operation O(log n), so the total is O(n log n).

## Binary search on a sorted array

Keep a range that must contain the answer, and halve it each step. Most bugs come from an unclear range, so choose
one convention and state its invariant. A safe one for "the first index where a condition becomes true":

- `lo, hi = 0, len(a)`, and the answer is in `[lo, hi]`.
- `while lo < hi`, take `mid = (lo + hi) // 2`.
- If the condition holds at `mid`, set `hi = mid`; otherwise set `lo = mid + 1`.
- The loop ends with `lo == hi`, the answer.

Each step shrinks the range, so it always ends. Setting `lo = mid` instead of `mid + 1` can loop forever when
`hi = lo + 1`. In languages with fixed-size integers, compute `mid = lo + (hi - lo) // 2` to avoid overflow; Python
integers don't overflow.

Python's `bisect` module does this for you. `bisect_left(a, x)` returns the first index with `a[i] >= x`, and
`bisect_right(a, x)` the first with `a[i] > x`. Their difference counts the copies of `x`.

## Binary search on the answer

Some problems ask for the smallest (or largest) value that makes something possible: the smallest ship capacity,
the slowest eating speed, the shortest time. If a value works and every larger value also works, the condition is
**monotonic**. Binary search the values instead of an array:

1. Find a low bound that can't be beaten and a high bound that surely works.
2. Write `feasible(x)`, usually a greedy O(n) check.
3. Find the first `x` where `feasible(x)` is true, using the pattern above.

**Complexity:** O(n × log(range)), where range is `hi - lo`. **Signals:** "minimise the maximum", "at least",
"within D days", and a large answer range with a cheap check.

## Common bugs

- Off-by-one bounds, or a loop that never ends because `lo` doesn't move past `mid`.
- A `feasible` check that isn't monotonic, which makes the search meaningless.
- Bounds that miss the answer: here, the capacity must be at least the heaviest parcel.
- Comparing items that can't be compared on a heap tie.
- Assuming the input is sorted when the prompt didn't say so.

## Worked example

**Problem 1:** given meetings as half-open `[start, end)` times, return the fewest rooms needed.

**Approach:** sort by start and keep a min-heap of end times. **Complexity:** O(n log n) time, O(n) space.

**Problem 2:** parcels with given weights must ship in order, one ship trip per day. Return the smallest ship
capacity that ships them all within `days` days.

**Approach:** the capacity lies between the heaviest parcel and the total weight. A larger capacity never needs
more days, so binary search for the first capacity that fits. **Complexity:** O(n log(sum − max)) time, O(1) extra
space.

Save as `rooms_and_capacity.py`.

```python
import heapq
import random
from bisect import bisect_left, bisect_right


def min_rooms(meetings):
    """Fewest rooms for half-open [start, end) meetings, so (1, 3) and (3, 5) can share."""
    ends = []                                  # min-heap: end time of each room in use
    for start, end in sorted(meetings):
        if ends and ends[0] <= start:          # the room that frees up first is free now
            heapq.heapreplace(ends, end)       # pop that end time and push ours
        else:
            heapq.heappush(ends, end)          # every room is busy: open another
    return len(ends)


def days_needed(weights, capacity):
    days, load = 1, 0
    for w in weights:
        if load + w > capacity:                # this parcel starts a new day
            days, load = days + 1, 0
        load += w
    return days


def min_capacity(weights, days):
    """Smallest capacity that ships the parcels, in order, within `days` days."""
    lo, hi = max(weights), sum(weights)        # below lo never works; hi always works
    while lo < hi:                             # invariant: the answer is in [lo, hi]
        mid = (lo + hi) // 2
        if days_needed(weights, mid) <= days:
            hi = mid                           # mid works; a smaller one might too
        else:
            lo = mid + 1                       # mid fails, so everything below it fails
    return lo


print(min_rooms([(0, 30), (5, 10), (15, 20)]))
print(min_rooms([(1, 3), (3, 5)]))
print(min_rooms([]))
print(min_capacity([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 5))
print(min_capacity([3, 2, 2, 4, 1, 4], 3))

scores = [10, 20, 20, 30]
print(bisect_left(scores, 20), bisect_right(scores, 20), bisect_right(scores, 20) - bisect_left(scores, 20))

rng = random.Random(11)
for _ in range(300):
    weights = [rng.randint(1, 20) for _ in range(rng.randint(1, 10))]
    days = rng.randint(1, len(weights))
    linear = next(c for c in range(max(weights), sum(weights) + 1) if days_needed(weights, c) <= days)
    assert min_capacity(weights, days) == linear
print("300 random cases agree with a linear scan")
```

Run `python rooms_and_capacity.py`. Expected output:

```text
2
1
0
15
6
1 3 2
300 random cases agree with a linear scan
```

- **First line:** `(5, 10)` and `(15, 20)` both overlap `(0, 30)`, but not each other, so they share a room.
- **Second line:** with half-open times, a meeting ending at 3 frees its room for one starting at 3.
- **Fourth line:** capacity 15 ships `[1..5] [6, 7] [8] [9] [10]` in 5 days; capacity 14 needs 6.
- **Sixth line:** 20 first appears at index 1, the first item greater than 20 is at index 3, so there are two 20s.

## Talk it through

"The answer is a capacity, and if a capacity works, any larger one works too. So I can binary search the capacity
between the heaviest parcel and the total weight. For each guess, a greedy pass counts the days in O(n). The
search takes about log of the range steps, so O(n log(sum − max)) in total. I keep the answer in `[lo, hi]` and
stop when they meet."

## Interview questions

These answers were run on Python 3.15.2, and each solution was checked against a simpler, slower answer on 1,000
random inputs.

**Q: How do you find the 2nd largest number in `[3, 2, 1, 5, 6, 4]`?**
Keep a min-heap of at most k items: push each number and pop when the heap grows past k. The top is then the k-th
largest, here 5, in O(n log k) time and O(k) space. `heapq.nlargest(2, nums)` gave `[6, 5]` and does the same
internally. Mention quickselect, O(n) on average, as the follow-up when k is close to n.

**Q: How do you merge k sorted lists?**
Push the first item of each list with its list index, pop the smallest, and push the next item from the same list:
O(n log k) for n items in total. In Python, `heapq.merge([1, 4, 7], [2, 5, 8], [3, 6, 9])` gave `1` to `9` in
order, and it is lazy, so it also merges files or streams too big for memory.

**Q: How do you keep a running median?**
Two heaps: a max-heap (negated values) for the lower half and a min-heap for the upper half, kept the same size or
with the lower half one larger. Each insert is O(log n) and reading the median is O(1). The stream `5, 15, 1, 3`
gave medians `5, 10.0, 5, 4.0`, matching `statistics.median` of each prefix on every random stream.

**Q: Do `[1, 4]` and `[4, 5]` merge?**
With a `<=` check, yes: merging `[[1, 4], [4, 5]]` gave `[[1, 5]]`, and `[[1, 3], [2, 6], [8, 10], [15, 18]]`
gave `[[1, 6], [8, 10], [15, 18]]`. Whether touching intervals merge is a question to ask: closed ranges share the
point 4, but half-open meeting times `[1, 4)` and `[4, 5)` don't overlap, so use `<` for those.

**Q: How do you binary search a sorted array that has been rotated, such as `[4, 5, 6, 7, 0, 1, 2]`?**
At every `mid`, one half is still sorted: if `a[lo] <= a[mid]`, the left half is. Check whether the target lies in
that sorted half's range, and discard the other half if it does, or this half if it doesn't. Searching for 0 gave
index 4 and for 3 gave -1, in O(log n). The approach assumes distinct values; with duplicates, the worst case
becomes O(n).

**Q: Can binary search work on an unsorted array?**
Yes, when there's a monotonic question to ask. To find a peak (an element larger than its neighbours), compare
`a[mid]` with `a[mid + 1]`: if the right one is larger, a peak must exist to the right, so `lo = mid + 1`;
otherwise `hi = mid`. `[1, 2, 1, 3, 5, 6, 4]` gave index 5 (the 6), and every result on random arrays of distinct
values was a real peak.

## Practise it

**Practice:** A worker eats bananas from piles at a speed of `k` per hour, one pile at a time, and can't move to
another pile within the same hour. Find the smallest `k` that finishes all piles within `h` hours. Write the
feasibility check first, state the bounds, then give the complexity. Check: piles `[3, 6, 7, 11]` with `h = 8`
gives 4.

## References
- [`heapq`: heap queue algorithm](https://docs.python.org/3/library/heapq.html)
- [`bisect`: array bisection algorithm](https://docs.python.org/3/library/bisect.html)
- [Sorting techniques](https://docs.python.org/3/howto/sorting.html)
