**Baseline:** Java 25; everything here also works on Java 21. **Prerequisites:** "Tries and union-find: prefix search
over lesson names, and grouping with disjoint sets" in this topic.

## What you will learn

- How `int` and `long` values are stored in bits, the bitwise and shift operators, and the traps in `>>`, `>>>` and
  shift distances.
- Common bit tricks, the `Integer` methods that name them, and when `EnumSet` or `BitSet` is the better tool.
- Interval problems: merging overlapping sessions, counting rooms, and why the end-time convention changes the answer.

Bits show up at work in flags, permissions, hashing (`HashMap` spreads hash codes with a shift and XOR) and compact sets.
Intervals show up in calendars, booking, rate limits and log analysis. Both are favourites in coding interviews.

## Bits: two's complement and the operators

The JLS defines `byte`, `short`, `int` and `long` as "8-bit, 16-bit, 32-bit and 64-bit signed two's-complement
integers". In two's complement, -x is ~x + 1, so -13 is all ones except where 12 has ones (line 1).

With 13 = 1101:

- `a & b` keeps a 1 where both have one: `13 & 6` is 4 (0100).
- `a | b` keeps a 1 where either has one: `13 | 2` is 15 (1111).
- `a ^ b` (XOR) keeps a 1 where they differ: `13 ^ 6` is 11 (1011).
- `~a` flips every bit: `~13` is -14.
- `a << n` shifts left and fills with zeros: `13 << 1` is 26.
- `a >> n` shifts right and copies the sign bit: `-13 >> 1` is -7.
- `a >>> n` shifts right and fills with zeros: `-13 >>> 28` is 15.

Three rules from JLS 15.19 catch people out:

- `n >> s` is "floor(n / 2^s)", so `-13 >> 1` is -7, not -6, while `-13 / 2` is -6.
- `>>>` fills with zeros, so on a negative number it gives a large positive one.
- For an `int`, "only the five lowest-order bits of the right-hand operand are used as the shift distance". The
  distance is taken mod 32, so `1 << 32` is 1. Use `1L << 32` for a `long` (six bits, mod 64).

`&` binds less tightly than `==`, so `x & 1 == 0` does not compile ("bad operand types for binary operator '&'"); write
`(x & 1) == 0`.

## Bit tricks and the Integer methods

For x = 40 (101000), line 2 shows:

- `x & (x - 1)` clears the lowest set bit (100000). If the result is 0 and x is positive, x is a power of two.
- `x & -x` keeps only the lowest set bit (1000); `Integer.lowestOneBit` does the same.
- `Integer.bitCount` counts the ones, `Integer.numberOfTrailingZeros` counts the zeros below the lowest one, and
  `Integer.highestOneBit` keeps the top one (all since Java 5). `Integer.toBinaryString` prints the bits without
  leading zeros.
- `a ^ a` is 0 and `a ^ 0` is a, so XOR over a list where every value appears twice except one leaves that one value
  (line 4), in O(n) time and O(1) space.

A bitmask can also enumerate subsets: for n items, each number from 0 to 2^n - 1 is one subset, with bit i meaning
"item i is in" (line 6). It is the loop version of the subsets method from the recursion lesson in this topic.

## Flags, EnumSet and BitSet

Learner settings fit in one `int`: one bit per setting, `|=` to set, `&= ~flag` to clear, `^=` to toggle and
`(prefs & flag) != 0` to test (line 3). In Java code you write yourself, prefer `EnumSet`. Its documentation says that
"enum sets are represented internally as bit vectors" and recommends the class "as a high-quality, typesafe alternative
to traditional int-based" bit flags. It prints readable names and iterates in declaration order.

`BitSet` (since Java 1.0) is "a vector of bits that grows as needed". One `BitSet` per learner, with bit i set when
lesson i is finished, answers "which lessons did both finish?" with `and`, and "how many?" with `cardinality` (line 5).

## Intervals: sort first

Most interval problems start by sorting by start time. This lesson uses half-open intervals `[start, end)`: a session
from 60 to 90 includes minute 60 and stops just before minute 90, so a session from 90 to 120 follows it without
overlapping.

**Merging.** After sorting, walk the sessions and keep the last merged one. If the next one starts no later than the last
one ends, extend the last one's end (keep the larger end, because a short session can sit inside a long one, like
205 to 208 inside 200 to 210); otherwise start a new one. Line 7 also joins sessions that only touch, 60 to 90 and 90
to 120, which suits study time. That is O(n log n) for the sort and O(n) for the walk.

```mermaid
gantt
  title Study sessions before and after merging (minutes after 09:00)
  dateFormat HH:mm
  axisFormat %H:%M
  section Before
  0 to 30    :09:00, 30m
  25 to 50   :09:25, 25m
  60 to 90   :10:00, 30m
  90 to 120  :10:30, 30m
  200 to 210 :12:20, 10m
  205 to 208 :12:25, 3m
  section After
  0 to 50    :09:00, 50m
  60 to 120  :10:00, 60m
  200 to 210 :12:20, 10m
```

**Rooms.** How many rooms do the live classes need? Sort by start time and keep a `PriorityQueue` of the end times of
classes still running. Before placing a class, remove the classes that have ended; the most entries the queue ever holds
is the answer. With half-open times, a class ending at 60 frees its room for a class starting at 60, and the answer is 2.
Treating end times as inclusive makes the same four classes need 3 rooms (line 8). That is O(n log n) time and O(n)
space.

## Common mistakes

- `x & 1 == 0` instead of `(x & 1) == 0`.
- `1 << 32` for a 33rd bit: it is 1. Use `1L << n` when n can reach 32.
- `>>` where `>>>` was meant on negative numbers, or `>> 1` as "divide by 2" for negative values (it rounds down).
- `(x & (x - 1)) == 0` as a power-of-two check without `x > 0`: it accepts 0.
- Merging without sorting first, or keeping the later session's end instead of the larger end.
- Not deciding whether intervals are closed or half-open; the answer changes (line 8).

## Worked example

`BitsIntervals.java` prints the operators and shift rules, the bit tricks, flags beside an `EnumSet`, XOR to find a
value without a pair, two learners' progress as `BitSet`s, subsets by bitmask, merged study sessions and the rooms the
live classes need. Run it with `java BitsIntervals.java`.

```java
import java.util.ArrayList;
import java.util.Arrays;
import java.util.BitSet;
import java.util.Comparator;
import java.util.EnumSet;
import java.util.List;
import java.util.PriorityQueue;

public class BitsIntervals {
    enum Setting { EMAIL, DARK_MODE, CAPTIONS, OFFLINE }

    static final int EMAIL = 1, DARK_MODE = 1 << 1, CAPTIONS = 1 << 2, OFFLINE = 1 << 3;

    static String bits(int x) { return Integer.toBinaryString(x); }

    // Intervals are [start, end): a session from 60 to 90 includes minute 60 but not minute 90.
    static List<int[]> merge(int[][] sessions) {
        int[][] sorted = sessions.clone();
        Arrays.sort(sorted, Comparator.comparingInt(s -> s[0]));
        List<int[]> out = new ArrayList<>();
        for (int[] s : sorted) {
            int[] last = out.isEmpty() ? null : out.get(out.size() - 1);
            if (last != null && s[0] <= last[1]) last[1] = Math.max(last[1], s[1]);   // overlaps or touches
            else out.add(new int[] {s[0], s[1]});
        }
        return out;
    }

    static String show(List<int[]> list) {
        StringBuilder sb = new StringBuilder("[");
        for (int[] s : list) sb.append(sb.length() > 1 ? ", " : "").append(Arrays.toString(s));
        return sb.append("]").toString();
    }

    // Rooms needed: sort by start; a min-heap holds the end times of classes still running.
    static int rooms(int[][] classes, boolean halfOpen) {
        int[][] sorted = classes.clone();
        Arrays.sort(sorted, Comparator.comparingInt(c -> c[0]));
        PriorityQueue<Integer> ends = new PriorityQueue<>();
        int most = 0;
        for (int[] c : sorted) {
            while (!ends.isEmpty() && (halfOpen ? ends.peek() <= c[0] : ends.peek() < c[0])) ends.poll();
            ends.add(c[1]);
            most = Math.max(most, ends.size());
        }
        return most;
    }

    public static void main(String[] args) {
        System.out.println("1 13 = " + bits(13) + ", -13 = " + bits(-13) + "; 13 >> 1 = " + (13 >> 1)
                + ", -13 >> 1 = " + (-13 >> 1) + ", -13 >>> 28 = " + (-13 >>> 28)
                + "; 1 << 32 = " + (1 << 32) + ", 1L << 32 = " + (1L << 32));

        int x = 40;
        System.out.println("2 x = " + bits(x) + ": x & (x - 1) = " + bits(x & (x - 1)) + ", x & -x = " + bits(x & -x)
                + ", bitCount " + Integer.bitCount(x) + ", numberOfTrailingZeros " + Integer.numberOfTrailingZeros(x)
                + ", highestOneBit " + Integer.highestOneBit(x) + "; power of two: 64 " + ((64 & 63) == 0)
                + ", 96 " + ((96 & 95) == 0));

        int prefs = EMAIL | CAPTIONS;
        prefs |= OFFLINE;                      // set
        prefs &= ~EMAIL;                       // clear
        prefs ^= DARK_MODE;                    // toggle
        EnumSet<Setting> set = EnumSet.of(Setting.CAPTIONS, Setting.OFFLINE, Setting.DARK_MODE);
        System.out.println("3 flags " + bits(prefs) + ", captions on " + ((prefs & CAPTIONS) != 0)
                + ", email on " + ((prefs & EMAIL) != 0) + "; the same as an EnumSet: " + set);

        int[] ids = {7, 3, 5, 3, 7};
        int single = 0;
        for (int id : ids) single ^= id;       // pairs cancel: a ^ a == 0
        System.out.println("4 the lesson id that appears once in " + Arrays.toString(ids) + ": " + single);

        BitSet asha = new BitSet(), ben = new BitSet();
        for (int lesson : new int[] {1, 2, 3, 5, 8, 13}) asha.set(lesson);
        for (int lesson : new int[] {2, 3, 4, 8, 9}) ben.set(lesson);
        BitSet both = (BitSet) asha.clone(); both.and(ben);
        BitSet either = (BitSet) asha.clone(); either.or(ben);
        System.out.println("5 both finished " + both + " (" + both.cardinality() + "), either " + either
                + " (" + either.cardinality() + ")");

        String[] lessons = {"arrays", "heaps", "graphs"};
        List<String> subsets = new ArrayList<>();
        for (int mask = 0; mask < 1 << lessons.length; mask++) {
            List<String> pick = new ArrayList<>();
            for (int i = 0; i < lessons.length; i++) if ((mask & 1 << i) != 0) pick.add(lessons[i]);
            subsets.add(bits(mask) + "=" + pick);
        }
        System.out.println("6 " + subsets);

        int[][] sessions = {{60, 90}, {0, 30}, {25, 50}, {90, 120}, {200, 210}, {205, 208}};
        System.out.println("7 study sessions merged: " + show(merge(sessions)));

        int[][] classes = {{0, 60}, {30, 90}, {60, 120}, {100, 130}};
        System.out.println("8 rooms for live classes: end time exclusive " + rooms(classes, true)
                + ", end time inclusive " + rooms(classes, false));
    }
}
```

Output on JDK 25 (JDK 21 gives the same):

```text
1 13 = 1101, -13 = 11111111111111111111111111110011; 13 >> 1 = 6, -13 >> 1 = -7, -13 >>> 28 = 15; 1 << 32 = 1, 1L << 32 = 4294967296
2 x = 101000: x & (x - 1) = 100000, x & -x = 1000, bitCount 2, numberOfTrailingZeros 3, highestOneBit 32; power of two: 64 true, 96 false
3 flags 1110, captions on true, email on false; the same as an EnumSet: [DARK_MODE, CAPTIONS, OFFLINE]
4 the lesson id that appears once in [7, 3, 5, 3, 7]: 5
5 both finished {2, 3, 8} (3), either {1, 2, 3, 4, 5, 8, 9, 13} (8)
6 [0=[], 1=[arrays], 10=[heaps], 11=[arrays, heaps], 100=[graphs], 101=[arrays, graphs], 110=[heaps, graphs], 111=[arrays, heaps, graphs]]
7 study sessions merged: [[0, 50], [60, 120], [200, 210]]
8 rooms for live classes: end time exclusive 2, end time inclusive 3
```

Line 1: -13 >> 1 is floor(-6.5) = -7, and -13 >>> 28 keeps the top four bits, 1111 = 15. Line 3 starts from email and
captions (0101), sets offline (1101), clears email (1100) and toggles dark mode (1110).

## Practice and self-review

1. Write `isPowerOfTwo(int x)` that returns false for 0 and for negative numbers, and test it on 0, 1, 64, 96 and
   `Integer.MIN_VALUE`.
2. Count the bits set in every number from 0 to 15 using `bits[i] = bits[i >> 1] + (i & 1)`, and compare with
   `Integer.bitCount`.
3. Change `merge` so that sessions that only touch (60 to 90 and 90 to 120) stay separate.
4. The Practice room exercise for this lesson asks you to insert one session into a sorted list of sessions and merge,
   in one pass.

Self-review: why does `1 << 32` give 1, and what does the rooms answer depend on besides the class times?

## References

- [JLS 25, 4.2: Primitive types and values (two's complement)](https://docs.oracle.com/javase/specs/jls/se25/html/jls-4.html#jls-4.2)
- [JLS 25, 15.19: Shift operators](https://docs.oracle.com/javase/specs/jls/se25/html/jls-15.html#jls-15.19)
- [JLS 25, 15.22: Bitwise and logical operators](https://docs.oracle.com/javase/specs/jls/se25/html/jls-15.html#jls-15.22)
- [Integer (JDK 25 API): bitCount, numberOfTrailingZeros, highestOneBit, lowestOneBit, toBinaryString](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/lang/Integer.html)
- [EnumSet (JDK 25 API)](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/EnumSet.html)
- [BitSet (JDK 25 API)](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/BitSet.html)
- [PriorityQueue (JDK 25 API)](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/PriorityQueue.html)
