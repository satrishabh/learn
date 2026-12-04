**Baseline:** Python 3.15 for the examples; the ideas work in any language. **Prerequisites:** steps 1 to 7 of
this track, especially recursion from the graphs lesson.

Dynamic programming (DP) is careful recursion. You solve a problem by combining answers to smaller versions of
it, and you store each smaller answer so you never compute it twice. You don't need to spot the table at once.
Write the recursion first, then make it fast.

## Recognise a DP problem

- The question asks for a **count** ("how many ways"), an **optimum** ("fewest", "longest", "cheapest") or a
  **yes or no** ("can you make").
- You make a **sequence of choices** (take this coin or not; match, insert or delete this character), and each
  choice leaves a smaller problem of the same kind.
- **Overlapping subproblems:** different choice paths reach the same smaller problem. Without them, plain
  recursion or divide and conquer is enough.
- **Optimal substructure:** the best answer is built from best answers to the subproblems.
- Greedy looks tempting but you can find a counterexample. For coins `[1, 3, 4]` and amount 6, greedy takes
  4 + 1 + 1, three coins; the best is 3 + 3.

## From recursion to a table

1. **Write the brute-force recursion.** Pass only what changes between calls.
2. **Define the state in words.** "`best(a)` is the fewest coins that make amount `a`." If you can't say it in
   one sentence, the state is not clear yet.
3. **Write the recurrence and the base cases.** `best(0) = 0`; `best(a) = 1 + min(best(a - c))` over coins
   `c <= a`; no option means impossible (infinity).
4. **Memoise (top-down).** Cache each state's answer. In Python, `functools.cache` does this in one line. The
   recursion now runs once per state.
5. **Tabulate (bottom-up).** Fill an array in an order where every state's inputs are already filled. For coin
   change, that is amounts 0, 1, 2 and up. No recursion, so no recursion limit.
6. **Shrink the memory** if a row depends only on the previous row or two. Fibonacci needs two numbers, not a
   list.
7. **Rebuild the choices** if the question asks for them, not only the number. Store the choice made at each
   state, then walk back from the answer.

**Complexity = number of states × work per state.** Coin change has `amount + 1` states and tries every coin at
each one: O(amount × coins) time and O(amount) space. The plain recursion is exponential.

**Top-down or bottom-up?** Top-down is closer to the recursion, so it's quicker to get right, and it computes
only the states you reach. Bottom-up avoids deep recursion and function-call overhead, and makes memory savings
easy. In an interview, starting top-down and then offering bottom-up is a strong path.

## Two-dimensional states

When the input is two strings or a grid, the state usually needs two indices. **Edit distance** is the classic:
the fewest single-character inserts, deletes and replacements that turn `a` into `b`.

- **State:** `d[i][j]` is the edit distance between the first `i` characters of `a` and the first `j` of `b`.
- **Base cases:** `d[i][0] = i` (delete everything), `d[0][j] = j` (insert everything).
- **Recurrence:** if `a[i-1] == b[j-1]`, then `d[i][j] = d[i-1][j-1]`. Otherwise it is
  `1 + min(d[i-1][j], d[i][j-1], d[i-1][j-1])`, for a delete, an insert or a replace.
- **Order:** row by row, left to right. **Complexity:** O(m × n) time; O(m × n) space, or O(min(m, n)) if you keep
  only two rows.

For example, `"kitten"` to `"sitting"` is 3: replace k with s, replace e with i, and insert g.

## Common bugs

- **Wrong base case**, such as returning 0 instead of infinity for an impossible state, which makes impossible
  amounts look free.
- **Not reporting "impossible".** Convert infinity to the agreed value, such as −1, at the end.
- **Loop order in counting problems.** With the coin loop outside, each mix of coins counts once (combinations).
  With the amount loop outside, `1 + 2` and `2 + 1` both count (orderings). Ask which one the question wants.
- **A state missing information.** If two calls with the same state can have different answers, the state is
  incomplete, and the cache returns wrong results.
- **Deep top-down recursion.** Memoising doesn't reduce depth: amount 10,000 with a coin of 1 recurses 10,000
  levels deep.
- **Cache leaking between test cases.** Define the cached function inside the solver, or clear it between calls.

## Worked example

**Problem:** given coin values and an amount, return the fewest coins that make the amount exactly, or −1 if
it can't be made. Coins can be reused.

**Approach:** the plain recursion, then the memoised version, then a bottom-up table that also records which coin
it used. The file compares them with greedy, counts the plain recursion's calls, shows the loop-order difference
for counting, and shows the recursion limit.

**Complexity:** O(amount × coins) time and O(amount) space for both the memoised and the table version.

Save as `coin_change.py`.

```python
from functools import cache

INF = float("inf")


def fewest_plain(coins, amount, calls):
    """Plain recursion. calls[0] counts how often it runs."""
    calls[0] += 1
    if amount == 0:
        return 0
    best = INF
    for c in coins:
        if c <= amount:
            best = min(best, 1 + fewest_plain(coins, amount - c, calls))
    return best


def fewest_memo(coins, amount):
    @cache
    def best(rest):                            # state: fewest coins that make `rest`
        if rest == 0:
            return 0
        options = [1 + best(rest - c) for c in coins if c <= rest]
        return min(options, default=INF)

    answer = best(amount)
    return (-1 if answer == INF else answer), best.cache_info().currsize


def fewest_table(coins, amount):
    """Bottom-up. dp[a] is the fewest coins that make a. Returns (count, coins used)."""
    dp = [0] + [INF] * amount
    last = [0] * (amount + 1)                  # last[a]: a coin used in a best way to make a
    for a in range(1, amount + 1):             # smaller amounts are always ready first
        for c in coins:
            if c <= a and dp[a - c] + 1 < dp[a]:
                dp[a] = dp[a - c] + 1
                last[a] = c
    if dp[amount] == INF:
        return -1, []
    used, a = [], amount
    while a:
        used.append(last[a])
        a -= last[a]
    return dp[amount], used


def greedy(coins, amount):
    used = []
    for c in sorted(coins, reverse=True):
        while amount >= c:
            used.append(c)
            amount -= c
    return used if amount == 0 else None


def count_ways(coins, amount, order_matters):
    dp = [1] + [0] * amount                    # one way to make 0: use no coins
    if order_matters:                          # amount outside: 1+2 and 2+1 both count
        for a in range(1, amount + 1):
            for c in coins:
                if c <= a:
                    dp[a] += dp[a - c]
    else:                                      # coin outside: each mix of coins counts once
        for c in coins:
            for a in range(c, amount + 1):
                dp[a] += dp[a - c]
    return dp[amount]


coins = [1, 3, 4]
print("table:", fewest_table(coins, 6), "greedy:", greedy(coins, 6))

calls = [0]
fewest_plain(coins, 30, calls)
print("amount 30: plain recursion made", calls[0], "calls; memo stored",
      fewest_memo(coins, 30)[1], "states")

print(fewest_table([2], 3), fewest_memo([2], 3)[0])
print(count_ways([1, 2], 3, order_matters=False), count_ways([1, 2], 3, order_matters=True))

for amount in range(80):
    assert fewest_memo(coins, amount)[0] == fewest_table(coins, amount)[0]
print("memo and table agree for amounts 0 to 79")

try:
    fewest_memo([1], 10_000)
except RecursionError:
    print("memo: RecursionError; table:", fewest_table([1], 10_000)[0])
```

Run `python coin_change.py`. Expected output (the plain recursion may take a moment):

```text
table: (2, [3, 3]) greedy: [4, 1, 1]
amount 30: plain recursion made 2550408 calls; memo stored 31 states
(-1, []) -1
2 3
memo and table agree for amounts 0 to 79
memo: RecursionError; table: 10000
```

- **First line:** the table finds 3 + 3; greedy grabs the 4 first and needs three coins.
- **Second line:** over 2.5 million calls without a cache, against 31 states (amounts 0 to 30) with one. This
  is the overlapping-subproblems signal, measured.
- **Third line:** only even amounts can be made from 2s, so both versions report −1.
- **Fourth line:** amount 3 from `[1, 2]`: two mixes (1+1+1 and 1+2), three orderings (1+1+1, 1+2, 2+1).
- **Last line:** the memoised version recurses once per amount and hits the limit; the table doesn't recurse.

## Talk it through

Say the parts in this order, and the interviewer can follow every step:

1. "The state is `best(a)`, the fewest coins that make amount `a`."
2. "The last coin is some `c`, so `best(a) = 1 + min(best(a - c))`. `best(0)` is 0, and an amount with no option
   is impossible."
3. "Smaller amounts are needed first, so I fill the table from 0 upwards."
4. "There are `amount + 1` states, each trying every coin: O(amount × coins) time and O(amount) space."
5. "Greedy fails for `[1, 3, 4]` and 6, which is why I'm not using it."

## Interview questions

Each answer was run in Python 3.15.2. Every DP solution matched a brute force that tries every choice, on 500 to
1,000 random inputs.

**Q: In a one-row 0/1 knapsack, why must the capacity loop run downwards?**
So that each item is used at most once. Going down, `dp[c - w]` still holds the value from before this item was
considered. Going up, it may already include the item, so the item gets reused. With weights `[1, 3, 4, 5]`, values
`[1, 4, 5, 7]` and capacity 10, the downward loop gave 13 (items 1, 4 and 5, matching the brute force), and the
upward loop gave 14 (the weight-5 item twice). On 1,000 random cases, the upward loop always matched unbounded
knapsack instead. Same code, one loop direction: that's the difference between the two problems.

**Q: House robber: no two adjacent houses. State, recurrence and space?**
`best(i)` is the most you can take from the first `i` houses: `best(i) = max(best(i-1), best(i-2) + a[i-1])`,
skip this house or take it. Only two previous values are needed, so it runs in O(n) time and O(1) space
(`prev, cur = cur, max(cur, prev + x)`). `[2, 7, 9, 3, 1]` gives 12 (2 + 9 + 1). It matched the brute force over
every non-adjacent subset on 1,000 random arrays.

**Q: Longest increasing subsequence in O(n log n). Is the `tails` array the subsequence?**
No. `tails[k]` is the smallest possible last value of an increasing subsequence of length `k + 1`, updated with a
binary search per element. Its **length** is the answer, but for `[3, 4, 1]` it ends as `[1, 4]`, which isn't a
subsequence at all (1 comes after 4). To return the subsequence itself, store each element's predecessor index and
walk back. The O(n²) DP, the `tails` version and the brute force agreed on 1,000 random arrays.

**Q: Count the ways to climb `n` stairs taking 1 or 2 steps. Any problem with large `n`?**
The count is a Fibonacci number, so it grows exponentially. For `n = 91` it is 7,540,113,804,746,346,429. For
`n = 92`, it's 12,200,160,415,121,876,738, which is more than a signed 64-bit integer holds, so a Java `long`
overflows. Python's integers don't overflow, which hides the problem. Interview versions usually ask for the
answer modulo 1,000,000,007; take the modulus at each step (for `n = 92`, the result is 720,754,435).

**Q: You put `@cache` on a recursive function that takes a list. What happens?**
`TypeError: unhashable type: 'list'`: the cache stores arguments as dictionary keys, so they must be hashable.
Pass a tuple, or, better, keep the list outside the cached function and make the state just the index
(`best(i)`). That also keeps the state small, which is the point of DP.

**Q: Longest common subsequence or longest common substring?**
Ask, because they differ. For `"abcde"` and `"ace"`, the longest common subsequence is 3 (`ace`, gaps allowed), and
the longest common substring is 1 (contiguous). In the table, a mismatch in the subsequence version carries forward
`max(d[i-1][j], d[i][j-1])`. In the substring version, a mismatch resets the cell to 0, and the answer is the
largest cell anywhere, not the last one. Both matched brute forces on 500 random pairs of strings.

## Practise it

**Practice:** Solve edit distance with a table, following the recurrence above. Check that `"kitten"` to
`"sitting"` gives 3 and that `""` to `"abc"` gives 3. Then cut the memory to two rows, and explain the
complexity before and after.

## References
- [`functools.cache` and `lru_cache`](https://docs.python.org/3/library/functools.html#functools.cache)
- [`sys.setrecursionlimit`](https://docs.python.org/3/library/sys.html#sys.setrecursionlimit)
- [`float("inf")` and other float values](https://docs.python.org/3/library/functions.html#float)
