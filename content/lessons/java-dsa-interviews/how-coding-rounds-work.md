**Baseline:** Java 25 (the current LTS, generally available since 16 September 2025); the code also runs on Java 21. **Who this is for:** anyone with a coding round coming up who wants to solve it in Java and be scored well for it.

## What you will learn

- What a coding round looks like at different companies, from the facts they publish themselves.
- The four things interviewers score, and what each looks like in a Java answer.
- A 45-minute plan you can follow without watching the clock.
- What to say out loud at each step, so the interviewer can score you.
- Three Java mistakes that cost candidates a correct solution.

## What a coding round is

A coding round gives you a problem, a shared editor or a whiteboard, and a fixed time. You talk to an engineer
while you solve it. The format varies, so read your recruiter's guide, but the published facts agree on the shape:

- Meta describes its first technical screen as a 45-minute conversation with an engineer.
- Amazon's preparation page for its SDE II role describes an online assessment of 90 minutes with two technical
  questions, then a loop of four 55-minute interviews. It asks for syntactically correct code, not
  pseudocode, and suggests practising without an IDE.

So expect 45 to 55 minutes, one or two problems, and an editor that may not compile or run your code. Plan for
one main problem and at least one follow-up question about it.

## What interviewers score

The Tech Interview Handbook, which compares the rubrics of large tech companies, finds them roughly similar and
groups them into four areas. Amazon's own page points the same way: it asks for robust, well-tested code, then a
look at the runtime complexity.

| Area | Strong signal | Weak signal |
|---|---|---|
| Communication | Asks clarifying questions, explains the plan before typing, narrates while coding | Silence, then a wall of code |
| Problem solving | Reaches a working approach, states its time and space cost, improves it with few hints | Jumps to code, can't say why it is fast |
| Coding | Correct, readable Java: good names, small helper methods, the right collection | Off-by-one errors, unclear variables, guessed API calls |
| Testing | Walks through an example, finds their own bug, checks edge cases | Says "done" without checking |

Two points matter most. First, the interviewer can only score what they hear, so a correct idea you never say
out loud earns little. Second, a working brute force with a clear complexity is worth more than a half-written
optimal solution.

## A 45-minute plan

No company publishes a minute-by-minute split, so the timings below are this course's suggestion. Use them as
checkpoints, not a script: if clarifying takes eight minutes because the problem is subtle, that's fine.

```mermaid
flowchart TD
    accTitle: A suggested plan for a 45-minute coding round
    accDescr: Five steps in order. Clarify and agree on examples, about 5 minutes. Brute force with its cost, then a better idea, about 7 minutes. Code the agreed approach while talking, about 20 minutes. Test with an example and edge cases, about 8 minutes. Follow-ups and your questions, about 5 minutes. If stuck at step 2, shrink the input, draw it, or ask for a hint.
    A["1. Clarify, agree on examples (about 5 min)"] --> B["2. Brute force and its cost, then a better idea (about 7 min)"]
    B --> C["3. Code the agreed approach, talking as you go (about 20 min)"]
    C --> D["4. Test: walk an example, then edge cases (about 8 min)"]
    D --> E["5. Follow-ups and your questions (about 5 min)"]
    B -. stuck .-> F["Shrink the input, draw it, ask for a hint"]
    F -.-> B
```

**1. Clarify.** Restate the problem in one sentence. Ask about input size, value ranges (do they fit in an
`int`?), duplicates, empty input, and what to return when there is no answer. Write one small example and its
expected output in the editor: it becomes your first test.

**2. Brute force, then better.** Say the simplest correct approach and its cost: "Compare every pair, so O(n²)
time and O(1) extra space." Then look for the repeated work it does, and remove it, usually with a hash map, a
sort, two pointers or a heap. Get a nod from the interviewer before you type.

**3. Code.** Write the method signature first, with real Java types. Keep `main` or a test call at the bottom.
Name things for what they hold (`seen`, `countById`), and pull a fiddly step into a helper. Keep talking: "Now I
add each id to the set; `add` returns false if it was already there."

**4. Test.** Run your example by hand, line by line, tracking the variables. Then try the edge cases you listed
in step 1: empty input, one element, all equal, the largest values. Fix bugs out loud; finding your own bug is a
good signal.

**5. Follow-ups.** Typical ones: "Can you do it in less memory?", "What if the input doesn't fit in memory?",
"What if it's a stream?". Answer with the trade-off, even if you don't code it.

## What to say, step by step

You don't need a script, but these sentences keep you scored:

- "Before I start, can I check a few things about the input?"
- "The simplest approach is ..., which is O(...) because .... It does the same lookup again for every element, so
  a hash set should get it to O(n)."
- "I'll use `int[]` rather than `List<Integer>` here, because there's no boxing and `==` compares values."
- "Let me trace the example: after index 2, `seen` holds 4, 7 and 2 ..."
- "I think this is done. Let me check the empty array and a single element first."

## Common mistakes

- **Comparing boxed numbers with `==`.** Java guarantees that boxing reuses the same object only for values from
  -128 to 127 (JLS 5.1.7), so `==` on two `Integer` objects compares identities and can fail on larger values. Use `int`, or `equals`. The
  worked example shows it happening.
- **Overflow.** Sums and products of `int` values wrap around silently. If a total can pass about 2.1 billion,
  use `long`, or `Math.addExact`, which throws `ArithmeticException` instead of wrapping.
- **Calling the wrong overload.** On a `List<Integer>`, `list.remove(id)` with an `int` removes by **index**.
  To remove the value, call `list.remove(Integer.valueOf(id))`.
- **Coding before agreeing.** Ten minutes on the wrong approach can't be won back. Get a yes first.
- **Silent debugging.** If you're stuck, say what you're checking. The interviewer may help, and they can't score
  thoughts you keep to yourself.

## Worked example

The problem, written for this course: a learner's activity log is an array of lesson ids in the order they were
opened. Return the first lesson id that is opened a second time (the one whose second opening comes earliest),
or -1 if no lesson is opened twice.

Clarifying answers: ids are non-negative `int` values, the log may be empty, and up to 100,000 entries. The
brute force compares each entry with everything before it. The better approach remembers what it has seen in a
`HashSet`: `Set.add` returns false when the element is already present, so the first false is the answer. The
last method shows the boxing trap.

```java
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

public class FirstRepeat {
    static long comparisons;

    // Brute force: for each position j, look back for the same id. O(n^2) time, O(1) extra space.
    static int firstRepeatBrute(int[] log) {
        for (int j = 1; j < log.length; j++) {
            for (int i = 0; i < j; i++) {
                comparisons++;
                if (log[i] == log[j]) return log[j];
            }
        }
        return -1;
    }

    // One pass: Set.add returns false when the id is already there. O(n) time, O(n) space.
    static int firstRepeat(int[] log) {
        Set<Integer> seen = new HashSet<>();
        for (int id : log) {
            if (!seen.add(id)) return id;
        }
        return -1;
    }

    // The trap: the same brute force on a List<Integer>, comparing the boxed objects with ==.
    static int firstRepeatBoxed(List<Integer> log) {
        for (int j = 1; j < log.size(); j++) {
            for (int i = 0; i < j; i++) {
                if (log.get(i) == log.get(j)) return log.get(j);
            }
        }
        return -1;
    }

    public static void main(String[] args) {
        int[][] cases = { {4, 7, 2, 7, 4}, {1, 2, 3}, {}, {9, 9}, {1000, 5, 1000} };
        for (int[] log : cases) {
            System.out.println(Arrays.toString(log) + " -> brute " + firstRepeatBrute(log)
                    + ", set " + firstRepeat(log));
        }

        int[] distinct = new int[10_000];
        for (int i = 0; i < distinct.length; i++) distinct[i] = i;
        comparisons = 0;
        firstRepeatBrute(distinct);
        System.out.println("10,000 distinct ids: brute force made " + comparisons + " comparisons");

        List<Integer> small = new ArrayList<>(List.of(4, 7, 2, 7, 4));
        List<Integer> large = new ArrayList<>(List.of(1000, 5, 1000));
        System.out.println("boxed == on " + small + " -> " + firstRepeatBoxed(small));
        System.out.println("boxed == on " + large + " -> " + firstRepeatBoxed(large));
    }
}
```

Output on JDK 25 (the same on JDK 21):

```text
[4, 7, 2, 7, 4] -> brute 7, set 7
[1, 2, 3] -> brute -1, set -1
[] -> brute -1, set -1
[9, 9] -> brute 9, set 9
[1000, 5, 1000] -> brute 1000, set 1000
10,000 distinct ids: brute force made 49995000 comparisons
boxed == on [4, 7, 2, 7, 4] -> 7
boxed == on [1000, 5, 1000] -> -1
```

Both correct versions agree on every case, including the empty log. With no repeat, the brute force makes
n(n-1)/2 comparisons: almost 50 million for 10,000 ids, against 10,000 set insertions. The boxed version finds 7
because small values come from the `Integer` cache, then misses 1000: the two 1000s are different objects. The
spec guarantees the cache only for -128 to 127, so never rely on `==` for boxed values.

**Complexity:** brute force O(n²) time and O(1) extra space; the set version O(n) expected time and O(n) space.

## Practice and self-review

1. Set a 45-minute timer and solve the worked example's problem again without looking, out loud, following the
   five steps. Record yourself and check: did you state the brute force and its cost before coding?
2. Change the problem to "return the index of the second opening". What changes in each version?
3. The Practice room has three exercises for this topic: one per Java trap above. Do one under the timer.

Self-review: can you name the four scored areas, and say one thing you'd do in each?

## References

- [JDK 25 project page (release schedule and general availability)](https://openjdk.org/projects/jdk/25/)
- [Set (JDK 25 API): add returns false if the element is already present](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/Set.html)
- [Integer (JDK 25 API): valueOf and the -128 to 127 cache](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/lang/Integer.html)
- [JLS 25, section 5.1.7: boxing conversion](https://docs.oracle.com/javase/specs/jls/se25/html/jls-5.html#jls-5.1.7)
- [List (JDK 25 API): remove(int) and remove(Object)](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/List.html)
- [Math (JDK 25 API): addExact](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/lang/Math.html)
- [Meta: preparing for the technical screen](https://www.metacareers.com/swe-prep-techscreen/)
- [Amazon: interview preparation for software development engineers](https://atoz.amazon/en-us/jobs/hiring-process/interview-prep/software-development-engineer-ii)
- [Tech Interview Handbook: coding interview rubrics](https://www.techinterviewhandbook.org/coding-interview-rubrics/)
