**Baseline:** Java 25; everything here also works on Java 21. **Prerequisites:** the collections cheat sheet and
"Complexity in one minute" in this topic.

## What you will learn

- The four ways a hash table speeds up an array problem: "seen it?", "where is its partner?", "how many?" and
  "which group?".
- The two-sum family, solved in one pass, and the order of operations that makes it correct.
- Frequency counting with an `int[]` or a `HashMap`, and grouping by a normalised key.
- Two follow-ups interviewers like: the majority answer in constant space, and the longest run of consecutive
  numbers in linear time.
- For each problem: the brute force, the improvement, the cost of both, and the Java traps.

How the problems were chosen: we compared seven public practice lists (the Tech Interview Handbook's array,
hash-table and practice-plan pages, the GeeksforGeeks array and hashing lists, the NeetCode problem list, and the
USACO Guide). The pair-sum problem appeared in five of them, grouping anagrams in four, and the duplicate check,
longest consecutive run and majority element in three each. The problems below are written for this site.

## The idea: trade memory for a second loop

Most brute-force array solutions have a loop inside a loop: for each item, scan the others for something. A hash
table answers "is it there?" in constant expected time, so the inner scan becomes one lookup. The cost moves from
O(n²) time to O(n) expected time plus O(n) memory. Say that trade out loud in the interview: you are spending memory
to save time.

```mermaid
flowchart TD
    accTitle: Which hash structure answers the question
    accDescr: Four questions lead to four tools. Have I seen this value before? Use a HashSet. Where is the value that completes this one? Use a HashMap from value to index. How many times does each value occur? Use an int array for a small fixed alphabet, otherwise a HashMap from value to count. Which items belong together? Use a HashMap from a normalised key to a list.
    Q{"What does the inner loop look for?"}
    Q -->|"Have I seen this value?"| S["HashSet: add returns false on a repeat"]
    Q -->|"Where is its partner?"| M["HashMap value to index: look up target minus x"]
    Q -->|"How many of each?"| C["int[26] for a-z, else HashMap value to count"]
    Q -->|"Which belong together?"| G["HashMap normalised key to list"]
```

## The two-sum family

**Problem.** Given the lengths in minutes of the lessons in a playlist and a target, return the positions of two
different lessons whose lengths add up to the target, or nothing if no pair exists.

**Brute force.** Try every pair: O(n²) time, O(1) space. For 10⁵ lessons that is about 5 · 10⁹ pairs, too slow.

**Improvement.** Walk the array once. For each length `x`, the partner you need is `target - x`. Keep a `HashMap`
from each length seen so far to its index, and look the partner up before you store `x`. Looking up first is what
makes it correct: a lesson is never paired with itself, and two equal lengths (30 and 30 for a target of 60) still
pair, because the first 30 is already in the map when the second arrives. O(n) expected time, O(n) space.

Variants you will meet, and what changes:

- **Count the pairs** instead of returning one: store counts (`merge(x, 1, Integer::sum)`) and add the partner's
  count at each step.
- **The input is sorted:** two pointers from both ends give O(1) extra space. That is the next lesson's pattern.
- **Just "is there a repeat?"** is the same idea with a `HashSet`: `add` returns `false` when the element is already
  there, so one call both checks and inserts.

## Frequency maps and grouping

**Anagram check.** Two words are anagrams if they use the same letters the same number of times. The brute force is
to sort both and compare, O(k log k) for words of length k. Counting is O(k): for lowercase `a` to `z`, an `int[26]`
indexed by `c - 'a'` is faster and smaller than a `HashMap<Character, Integer>`, which boxes every key and count. Add
one for each letter of the first word and subtract one for each letter of the second; the words are anagrams if
every count ends at zero.

**Grouping.** To put words into anagram groups, give each word a key that all its anagrams share, and use
`computeIfAbsent(key, k -> new ArrayList<>()).add(word)`. Two keys work:

- the sorted letters: O(k log k) per word;
- the 26 counts written out as a string: O(k) per word.

So n words cost O(n · k log k) or O(n · k). The brute force, comparing every word with every group, is
O(n² · k).

**Majority answer.** Given the answers learners chose on a quiz question, find the one chosen by more than half of
them, if there is one. A count map finds it in O(n) time and O(n) space: `merge` returns the new count, so you can
stop as soon as a count passes `n / 2`. The follow-up is "now in O(1) space". The Boyer–Moore voting idea keeps one
candidate and a lead. A match adds one to the lead and a mismatch takes one away; when the lead is zero, the next
answer becomes the candidate. If a majority exists, it survives as the candidate. The method does not prove that a
majority exists, so a second pass counts the candidate.

## Longest run of consecutive numbers

**Problem.** Given the day numbers on which a learner studied, in any order and possibly repeated, find the longest
run of consecutive days.

**Brute force.** Sort and scan, O(n log n). Interviewers often ask for O(n).

**Improvement.** Put every day in a `HashSet`. A day starts a run only if the day before it is not in the set; from
each start, count upwards while the next day is present. The inner `while` looks expensive, but each day is counted
in exactly one run, and only from that run's start, so the total work is O(n) expected time, with O(n) space. Without
the "only from a start" check, a long run would be counted again from every day in it, which is O(n²).

## Worked example

`HashingPatterns.java` solves each problem above with test cases, including the edge cases interviewers probe:
equal values, no answer, an empty input and negative numbers.

```java
import java.util.*;

public class HashingPatterns {
    // 1. Two-sum: indices of two different lessons whose minutes add up to target.
    //    One pass, O(n) expected time, O(n) space. Look up the complement BEFORE storing the current value,
    //    so a lesson is never paired with itself and duplicates work.
    static int[] twoSum(int[] minutes, int target) {
        Map<Integer, Integer> indexOf = new HashMap<>();
        for (int i = 0; i < minutes.length; i++) {
            Integer j = indexOf.get(target - minutes[i]);
            if (j != null) return new int[] {j, i};
            indexOf.put(minutes[i], i);
        }
        return new int[0];
    }

    // 1b. Brute force: try every pair. O(n^2) time, O(1) space.
    static int[] twoSumBrute(int[] minutes, int target) {
        for (int i = 0; i < minutes.length; i++)
            for (int j = i + 1; j < minutes.length; j++)
                if (minutes[i] + minutes[j] == target) return new int[] {i, j};
        return new int[0];
    }

    // 2. Any repeat? HashSet.add returns false when the element is already there. O(n) time, O(n) space.
    static boolean hasRepeat(int[] ids) {
        Set<Integer> seen = new HashSet<>();
        for (int id : ids) if (!seen.add(id)) return true;
        return false;
    }

    // 3. Anagram check over lowercase a-z: count up for one word, down for the other. O(n) time, O(1) space.
    static boolean anagram(String a, String b) {
        if (a.length() != b.length()) return false;
        int[] count = new int[26];
        for (int i = 0; i < a.length(); i++) {
            count[a.charAt(i) - 'a']++;
            count[b.charAt(i) - 'a']--;
        }
        for (int c : count) if (c != 0) return false;
        return true;
    }

    // 3b. Simpler but slower: sort both words. O(k log k) time, O(k) space for the char arrays.
    static boolean anagramBySorting(String a, String b) {
        char[] x = a.toCharArray(), y = b.toCharArray();
        Arrays.sort(x);
        Arrays.sort(y);
        return Arrays.equals(x, y);
    }

    // 4. Group anagrams: words with the same letter counts share a key. O(n * k) for n words of length k.
    static Collection<List<String>> groupAnagrams(List<String> words) {
        Map<String, List<String>> groups = new LinkedHashMap<>();   // keeps first-seen order for stable output
        for (String w : words) {
            int[] count = new int[26];
            for (char c : w.toCharArray()) count[c - 'a']++;
            groups.computeIfAbsent(Arrays.toString(count), k -> new ArrayList<>()).add(w);
        }
        return groups.values();
    }

    // 5. Majority answer (more than half the votes): a frequency map, O(n) time and O(n) space.
    static Optional<String> majority(List<String> votes) {
        Map<String, Integer> count = new HashMap<>();
        for (String v : votes)
            if (count.merge(v, 1, Integer::sum) > votes.size() / 2) return Optional.of(v);
        return Optional.empty();
    }

    // 5b. The same in O(1) space (Boyer-Moore voting), then a second pass to confirm a majority exists.
    static Optional<String> majorityConstantSpace(List<String> votes) {
        String candidate = null;
        int lead = 0;
        for (String v : votes) {
            if (lead == 0) candidate = v;
            lead += v.equals(candidate) ? 1 : -1;
        }
        final String c = candidate;
        long n = votes.stream().filter(v -> v.equals(c)).count();
        return n > votes.size() / 2 ? Optional.of(c) : Optional.empty();
    }

    // 6. Longest run of consecutive day numbers: start counting only at a day whose previous day is absent.
    //    Each day is visited a constant number of times: O(n) expected time, O(n) space.
    static int longestStreak(int[] days) {
        Set<Integer> set = new HashSet<>();
        for (int d : days) set.add(d);
        int best = 0;
        for (int d : set) {
            if (set.contains(d - 1)) continue;          // not the start of a run
            int length = 1;
            while (set.contains(d + length)) length++;
            best = Math.max(best, length);
        }
        return best;
    }

    public static void main(String[] args) {
        System.out.println("1 twoSum [25,40,15,35] to 50: " + Arrays.toString(twoSum(new int[] {25, 40, 15, 35}, 50)));
        System.out.println("  twoSum [30,30] to 60: " + Arrays.toString(twoSum(new int[] {30, 30}, 60))
                + ", [30] to 60: " + Arrays.toString(twoSum(new int[] {30}, 60))
                + ", [-5,20,7] to 2: " + Arrays.toString(twoSum(new int[] {-5, 20, 7}, 2)));
        System.out.println("  brute force agrees: " + Arrays.equals(twoSum(new int[] {25, 40, 15, 35}, 50), twoSumBrute(new int[] {25, 40, 15, 35}, 50)));
        System.out.println("2 repeat in [4,8,15,8]: " + hasRepeat(new int[] {4, 8, 15, 8})
                + ", in [4,8,15]: " + hasRepeat(new int[] {4, 8, 15}) + ", in []: " + hasRepeat(new int[0]));
        System.out.println("3 anagram listen/silent: " + anagram("listen", "silent")
                + ", heaps/shape: " + anagram("heaps", "shape") + ", maps/spam: " + anagram("maps", "spam")
                + ", tree/trees: " + anagram("tree", "trees") + ", aab/abb: " + anagram("aab", "abb"));
        System.out.println("  sorting agrees on aab/abb and heaps/shape: " + (anagramBySorting("aab", "abb") == anagram("aab", "abb") && anagramBySorting("heaps", "shape") == anagram("heaps", "shape")));
        System.out.println("4 groups: " + groupAnagrams(List.of("heaps", "maps", "phase", "spam", "graph", "shape", "amps")));
        List<String> votes = List.of("B", "A", "B", "C", "B", "B", "A");
        System.out.println("5 majority " + votes + ": " + majority(votes) + ", constant space: " + majorityConstantSpace(votes));
        List<String> split = List.of("A", "B", "A", "B");
        System.out.println("  majority " + split + ": " + majority(split) + ", constant space: " + majorityConstantSpace(split));
        System.out.println("6 longest streak [10,4,11,2,3,12,1,20]: " + longestStreak(new int[] {10, 4, 11, 2, 3, 12, 1, 20})
                + ", []: " + longestStreak(new int[0]) + ", [5,5,5]: " + longestStreak(new int[] {5, 5, 5}));
    }
}
```

Output on JDK 25 (the same on JDK 21):

```text
1 twoSum [25,40,15,35] to 50: [2, 3]
  twoSum [30,30] to 60: [0, 1], [30] to 60: [], [-5,20,7] to 2: [0, 2]
  brute force agrees: true
2 repeat in [4,8,15,8]: true, in [4,8,15]: false, in []: false
3 anagram listen/silent: true, heaps/shape: true, maps/spam: true, tree/trees: false, aab/abb: false
  sorting agrees on aab/abb and heaps/shape: true
4 groups: [[heaps, phase, shape], [maps, spam, amps], [graph]]
5 majority [B, A, B, C, B, B, A]: Optional[B], constant space: Optional[B]
  majority [A, B, A, B]: Optional.empty, constant space: Optional.empty
6 longest streak [10,4,11,2,3,12,1,20]: 4, []: 0, [5,5,5]: 1
```

What to notice:

- `twoSum([30, 30], 60)` returns `[0, 1]`, and `twoSum([30], 60)` returns nothing: looking up before storing keeps
  a lesson from pairing with itself. The negative case `[-5, 20, 7]` with target 2 works because the map does not
  care about sign or order.
- `tree`/`trees` fails on length before any counting, and `aab`/`abb` fails because the counts differ even though the
  letters are the same.
- The groups come out in first-seen order because the example uses a `LinkedHashMap`. A plain `HashMap` gives no
  order, so do not promise one in an interview.
- With `[A, B, A, B]` neither method reports a majority. The voting method still picks a candidate, and only the
  second pass rejects it.
- `longestStreak` returns 4 for days 1 to 4 and 1 for `[5, 5, 5]`: the set removes repeats.

## Java traps in hashing problems

- **Comparing counts with `==`.** `map.get(a) == map.get(b)` compares two `Integer` objects. Java guarantees the same object only for
  boxed values from -128 to 127, so the comparison can be false for equal larger counts. Use `equals`, or compare
  `int` values. Lesson 1 of this topic shows it failing.
- **Unboxing `null`.** `int j = indexOf.get(x)` throws `NullPointerException` when `x` is missing. Keep the result
  as an `Integer` and check for `null`, as `twoSum` does, or use `getOrDefault`.
- **`char` arithmetic.** `c - 'a'` is an `int` from 0 to 25 only for lowercase ASCII letters. Ask about the
  alphabet: for arbitrary Unicode text, count in a `HashMap` instead.
- **Mutable keys.** Never use an array or a list you will change later as a `HashMap` key. Arrays hash by identity,
  so two `int[]` keys with the same contents do not match (JLS 10.7:
  arrays inherit `equals` and `hashCode` from `Object`). Convert to a `String` (as `Arrays.toString(count)` does) or a `List` you do not modify.
- **Changing a map while iterating over it.** The standard collections fail fast: their iterators throw
  `ConcurrentModificationException` on a best-effort basis, which is not guaranteed. Collect the changes and apply
  them after the loop, or use the iterator's `remove`.

## Complexity summary

| Problem | Brute force | With hashing | Extra space |
|---|---|---|---|
| Pair with a target sum | O(n²) | O(n) expected | O(n) |
| Any repeat | O(n²), or O(n log n) by sorting | O(n) expected | O(n) |
| Anagram check, words of length k | O(k log k) by sorting | O(k) | O(1) for `int[26]` |
| Group n anagrams | O(n² · k) | O(n · k) expected | O(n · k) |
| Majority answer | O(n²) | O(n) expected; voting O(n) | O(n); voting O(1) |
| Longest consecutive run | O(n log n) by sorting | O(n) expected | O(n) |

"Expected" because hash table operations are constant time on average, given a hash function that spreads the keys
(see the previous lesson).

## Practice and self-review

1. Change `twoSum` to return how many pairs add up to the target. What do you store in the map now?
2. Why does `longestStreak` iterate over the set and not over the original array? What would change with an array
   of a million copies of the same day?
3. Give a grouping key for "words that use the same set of letters, ignoring how often" (so `aab` and `ab` match).
4. The Practice room exercise for this lesson asks you to find pairs of learners whose quiz scores sum to a target,
   counting each pair once.

Self-review: for each problem, can you state the brute force, the improvement and both costs in under a minute?

## References

- [HashMap (JDK 25 API): get, put, constant-time performance](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/HashMap.html)
- [Map (JDK 25 API): merge, computeIfAbsent, getOrDefault](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/Map.html)
- [Set (JDK 25 API): add returns false for an existing element](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/Set.html)
- [LinkedHashMap (JDK 25 API): predictable iteration order](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/LinkedHashMap.html)
- [Arrays (JDK 25 API): sort, equals, toString](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/Arrays.html)
- [ConcurrentModificationException (JDK 25 API)](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/ConcurrentModificationException.html)
- [JLS 25, 10.7: Array members](https://docs.oracle.com/javase/specs/jls/se25/html/jls-10.html#jls-10.7)
- [JLS 25, 5.1.7: Boxing conversion and the cached range](https://docs.oracle.com/javase/specs/jls/se25/html/jls-5.html#jls-5.1.7)
- Lists used only to choose and rank the problems: [Tech Interview Handbook: arrays](https://www.techinterviewhandbook.org/algorithms/array/),
  [hash tables](https://www.techinterviewhandbook.org/algorithms/hash-table/) and
  [practice plan](https://www.techinterviewhandbook.org/best-practice-questions/);
  [GeeksforGeeks: top array problems](https://www.geeksforgeeks.org/top-50-array-coding-problems-for-interviews/) and
  [hashing problems](https://www.geeksforgeeks.org/top-50-problems-on-hash-data-structure-asked-in-sde-interviews/);
  [NeetCode problem list](https://github.com/neetcode-gh/leetcode)
