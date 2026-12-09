**Baseline:** Java 25; everything here also works on Java 21. **Prerequisites:** "Complexity, measured: Big-O,
counting steps, amortised cost and timing code honestly" in this topic.

## What you will learn

- What a Java array guarantees: fixed length, default values, checked indexes, and the run-time store check.
- How to copy and shift elements correctly with `System.arraycopy` and `Arrays.copyOf`, and why `clone` of a 2D array
  is shallow.
- How to build a generic dynamic array by hand: `get`, `set`, `add` at any index, `remove`, growth by half, and a
  fail-fast iterator.
- How `ArrayList` does the same thing, what each of its operations costs, and the iteration traps that come up in
  reviews and interviews.

Where this shows up: `ArrayList` is the list most Java code uses, and every page of learners, lessons or progress
rows passes through one. Interviews ask you to implement a dynamic array, to explain `ArrayList` growth, and to say
why removing from a list inside a for-each loop fails.

## Arrays: what the language guarantees

An array is an object with a fixed number of components, all of one type. The JLS (chapter 10) spells out the
rules you rely on:

- **Fixed length.** "Once an array object is created, its length never changes." The length is the `public final`
  field `length`, and to "grow" an array you create a new one and copy.
- **Default values.** `new int[3]` holds three zeros and `new String[2]` holds two `null`s: each component starts
  at its default value.
- **Checked indexes.** Arrays are 0-origin, the index is an `int` (a `long` index does not compile), and "all array
  accesses are checked at run time". An index below 0 or at least `length` throws
  `ArrayIndexOutOfBoundsException` (line 1 of the worked example).
- **Covariance and the store check.** A `String[]` can be assigned to an `Object[]` variable, so the compiler cannot
  stop you storing an `Integer` in it. The JVM checks every store into an array of a reference type at run time and
  throws `ArrayStoreException` (line 2). Generics close this hole at compile time: a `List<String>` cannot
  be assigned to a `List<Object>` variable.
- **Shallow clone.** Every array has a public `clone()` with no checked exception, but "a clone of a multidimensional
  array is shallow": a 2D array is an array of row arrays, and the clone shares the rows (line 4). Rows can also
  have different lengths: `{{1, 2, 3}, {4}}` is a valid `int[][]`.

Reading or writing one element by index is O(1). Everything that changes the size means a new array.

## Copying and shifting

Two library methods do almost all array copying:

- `Arrays.copyOf(original, newLength)` returns a new array, "truncating or padding with zeros" (or with `null`s for
  objects). It is how a growable array gets a bigger one.
- `System.arraycopy(src, srcPos, dest, destPos, length)` copies a range into an existing array. When source and
  destination are the same array, the copy behaves "as if" the range "were first copied to a temporary array", so
  overlapping shifts are safe in either direction. A bad position or length throws `IndexOutOfBoundsException`, and
  then "the destination is not modified".

The overlap rule matters. To open a gap at index 0 you shift everything one place to the right. A hand-written
loop that runs forwards copies the first element over and over: line 3 shows `[1, 1, 1, 1, 1]` from the loop
against `[1, 1, 2, 3, 4]` from `arraycopy`. A correct hand-written right shift has to run backwards.

## Build a dynamic array

A dynamic array keeps a backing array that is usually bigger than the number of elements, plus a `size`. The
worked example's `DynArray<E>` follows the same plan as `ArrayList`:

```mermaid
flowchart TD
    accTitle: Inserting into a dynamic array
    accDescr: To add an element at an index, first check that the index is between 0 and size. If the backing array is full, copy every element into a new array about one and a half times as large. Then shift the elements from the index to the end one place to the right, store the new element at the index and add one to size.
    A["add(index, e)"] --> B{"0 ≤ index ≤ size?"}
    B -- no --> X["IndexOutOfBoundsException"]
    B -- yes --> C{"backing array full?"}
    C -- yes --> D["grow: copy all size elements<br/>into an array 1.5 times as large"]
    C -- no --> E
    D --> E["shift elements index..size-1<br/>one place right (arraycopy)"]
    E --> F["store e at index, size++"]
```

- **Generic storage.** The backing array is an `Object[]`: creating an array of a non-reifiable type such as `E` is
  forbidden, because the JVM could not do the store check (JLS 10.5). `get` casts the
  element back to `E`; the cast is unchecked, but only `add` and `set` put elements in, so it is safe.
- **Index checks.** `Objects.checkIndex(index, size)` (since Java 9) throws `IndexOutOfBoundsException` unless
  `0 <= index < size`. Check against `size`, not the array's length: the slots after `size` are spare capacity, not
  elements. Line 7 shows `get(5)` on a list of 2 failing even though the backing array has 10 slots.
- **Growth.** The first add allocates 10 slots; after that each full array grows by half
  (`old + Math.max(1, old >> 1)`). Line 5 shows the capacities for 100 adds: 10, 15, 22, 33, 49, 73, 109, with 202
  elements copied in total. That is about 2 copies per add, the O(1) amortised cost from the previous lesson.
- **Shifting.** `add(index, e)` shifts `size - index` elements right; `remove(index)` shifts `size - index - 1` left.
  Adding 20,000 elements at the end shifts nothing; adding each one at index 0 shifts 199,990,000 (line 6). Both
  lists did the same 42,149 growth copies: the shifting is what makes front inserts O(n) each, O(n²) in total.
- **Clearing removed slots.** After shifting left, `remove` sets the old last slot to `null`. Without that the
  backing array keeps a reference to an element the list no longer contains, and the garbage collector cannot free
  it. `ArrayList` does the same: its `fastRemove` ends with `es[size = newSize] = null`.
- **Fail-fast iteration.** Every structural change (add, remove) increments `modCount`. The iterator remembers the
  value it started with and throws `ConcurrentModificationException` if it changes (line 8).

## ArrayList is the same idea

`ArrayList` is a resizable array behind the `List` interface. Its documentation and the JDK 25 source give:

| Operation | Cost |
|---|---|
| `get(i)`, `set(i, e)`, `size()`, `getLast()`, `removeLast()` | O(1) |
| `add(e)`, `addLast(e)` | O(1) amortised |
| `add(i, e)`, `remove(i)`, `addFirst(e)`, `removeFirst()` | O(n - i): shifts the elements after `i` |
| `contains(o)`, `indexOf(o)`, `remove(o)` | O(n): a linear scan |

The documentation lists the constant-time operations and adds that "all of the other operations run in linear time
(roughly speaking)". `getFirst`, `getLast`, `addFirst`, `addLast`, `removeFirst` and `removeLast` arrived with
sequenced collections, since Java 21 (JEP 431).

What the source adds (the documentation leaves the growth policy unspecified, so treat this as how JDK 25 behaves,
not a promise):

- `new ArrayList<>()` starts with an empty shared array and allocates 10 slots on the first add. The documentation
  describes this as "an empty list with an initial capacity of ten".
- `grow` asks for half the old capacity more (`oldCapacity >> 1`) as the preferred growth, with a minimum growth
  of what the add needs. Reading the private `elementData` field (which needs
  `--add-opens java.base/java.util=ALL-UNNAMED`, so only for experiments) shows the same capacities as `DynArray`:

```text
capacities while adding 100: [0, 10, 15, 22, 33, 49, 73, 109]
after trimToSize: 100
```

- `ensureCapacity(n)` grows once up front, and `new ArrayList<>(n)` starts at `n`; both avoid the repeated copies
  when you know the size. `trimToSize()` shrinks the backing array to the size, which is worth it only for a big,
  long-lived list that will not grow again.

`ArrayList<Integer>` stores references to `Integer` objects, not `int` values. For large numeric data an `int[]`
(or a hand-written growable `int` array) avoids an object per element.

## Common mistakes

- Checking an index against the backing array's length instead of `size`, so `get` returns `null` from spare
  capacity instead of throwing.
- Shifting right with a forward loop, which copies one element over the whole range. Use `System.arraycopy`.
- Forgetting to `null` the freed slot after a remove, which keeps removed objects alive.
- Growing by a fixed amount, or by `old >> 1` with no minimum, which is 0 when the capacity is 1.
- Calling `list.remove(0)` or `list.add(0, e)` in a loop: O(n) each. Use `ArrayDeque` for a queue (see the queues
  lesson later in this topic) or build the list in order.
- Removing from a list inside a for-each loop. Use `removeIf`, or an explicit `Iterator` and its `remove`.
- Believing a missing `ConcurrentModificationException` means the code is correct. Line 9 removes `"b"` from
  `[a, b, c]` during a for-each: no exception, because the iterator's `hasNext` is `cursor != size`, and both are 2
  after the remove, so `"c"` is never visited. The documentation warns that fail-fast behaviour "cannot be
  guaranteed".
- Treating `Arrays.asList` as a normal list: it is "a fixed-size list backed by the specified array". `set` writes
  through to the array; `add` and `remove` throw `UnsupportedOperationException` (line 10).
- Storing into a covariant array (`Object[] slots = new String[2]`) and meeting `ArrayStoreException` at run time.

## Worked example

`DynamicArrays.java` shows the array rules, then builds `DynArray<E>` and counts its growth copies and shifts, then
compares iteration behaviour with `ArrayList`.

```java
import java.util.ArrayList;
import java.util.Arrays;
import java.util.ConcurrentModificationException;
import java.util.Iterator;
import java.util.List;
import java.util.Locale;
import java.util.NoSuchElementException;
import java.util.Objects;

public class DynamicArrays {
    // A growable list built the way ArrayList is: a backing array that grows by half when it is full.
    static final class DynArray<E> implements Iterable<E> {
        private static final Object[] EMPTY = {};
        private Object[] elements = EMPTY;               // no array until the first add
        private int size;
        private int modCount;                            // structural changes, for the fail-fast iterator
        long grownCopies, shifted;                       // counters for the example
        final List<Integer> capacities = new ArrayList<>();

        int size() { return size; }

        @SuppressWarnings("unchecked")
        E get(int index) {
            Objects.checkIndex(index, size);             // 0 <= index < size, or IndexOutOfBoundsException
            return (E) elements[index];
        }

        E set(int index, E value) {
            E old = get(index);
            elements[index] = value;
            return old;
        }

        void add(E value) { add(size, value); }

        void add(int index, E value) {
            Objects.checkIndex(index, size + 1);         // index == size means append
            if (size == elements.length) grow();
            System.arraycopy(elements, index, elements, index + 1, size - index);   // shift right
            shifted += size - index;
            elements[index] = value;
            size++;
            modCount++;
        }

        E remove(int index) {
            E old = get(index);
            int moved = size - index - 1;
            System.arraycopy(elements, index + 1, elements, index, moved);         // shift left
            shifted += moved;
            elements[--size] = null;                     // drop the reference so it can be garbage-collected
            modCount++;
            return old;
        }

        private void grow() {
            int old = elements.length;
            int newCapacity = old == 0 ? 10 : old + Math.max(1, old >> 1);
            grownCopies += size;
            elements = Arrays.copyOf(elements, newCapacity);
            capacities.add(newCapacity);
        }

        @Override
        public Iterator<E> iterator() {
            return new Iterator<>() {
                private int next;
                private final int expected = modCount;

                public boolean hasNext() { return next < size; }

                public E next() {
                    if (modCount != expected) throw new ConcurrentModificationException();
                    if (next >= size) throw new NoSuchElementException();
                    return get(next++);
                }
            };
        }

        @Override
        public String toString() { return Arrays.toString(Arrays.copyOf(elements, size)); }
    }

    static String error(Runnable action) {
        try {
            action.run();
            return "no exception";
        } catch (RuntimeException e) {
            String name = e.getClass().getSimpleName();
            return e.getMessage() == null ? name : name + ": " + e.getMessage();
        }
    }

    public static void main(String[] args) {
        int[] scores = new int[3];
        String[] names = new String[2];
        System.out.println("1 new int[3] " + Arrays.toString(scores) + ", new String[2] " + Arrays.toString(names)
                + ", scores[3]: " + error(() -> scores[3]++));

        Object[] slots = new String[2];                  // allowed: String[] is a subtype of Object[]
        System.out.println("2 storing 42 in a String[] seen as Object[]: " + error(() -> slots[0] = 42));

        int[] a = {1, 2, 3, 4, 5};
        int[] b = a.clone();
        System.arraycopy(a, 0, a, 1, 4);
        for (int i = 0; i < 4; i++) b[i + 1] = b[i];     // a hand-written shift right, in the wrong direction
        System.out.println("3 shift right by one: arraycopy " + Arrays.toString(a) + ", forward loop " + Arrays.toString(b));

        int[][] progress = {{1, 2, 3}, {4}};             // rows can have different lengths
        int[][] copy = progress.clone();
        copy[0][0] = 99;
        copy[1] = new int[] {7};
        System.out.println("4 after editing the clone: original " + Arrays.deepToString(progress)
                + ", copy " + Arrays.deepToString(copy) + ", row 0 shared " + (copy[0] == progress[0]));

        DynArray<String> lessons = new DynArray<>();
        for (int i = 1; i <= 100; i++) lessons.add("lesson-" + i);
        System.out.println("5 100 adds: capacities " + lessons.capacities + ", " + lessons.grownCopies + " elements copied while growing");

        DynArray<Integer> atEnd = new DynArray<>(), atFront = new DynArray<>();
        for (int i = 0; i < 20_000; i++) { atEnd.add(i); atFront.add(0, i); }
        System.out.printf(Locale.ROOT, "6 20,000 adds: at the end shifted %,d, at index 0 shifted %,d (grow copies %,d each)%n",
                atEnd.shifted, atFront.shifted, atEnd.grownCopies);

        DynArray<String> learners = new DynArray<>();
        for (String s : List.of("asha", "ben", "chen", "dev")) learners.add(s);
        learners.shifted = 0;
        String first = learners.remove(0);
        String last = learners.remove(learners.size() - 1);
        System.out.println("7 removed " + first + " and " + last + ": " + learners + ", shifted " + learners.shifted
                + ", get(5): " + error(() -> learners.get(5)));

        System.out.println("8 adding while iterating: DynArray " + error(() -> { for (String s : learners) learners.add("x"); })
                + "; ArrayList " + error(() -> { List<String> l = new ArrayList<>(List.of("a", "b", "c")); for (String s : l) l.add("x"); }));

        List<String> abc = new ArrayList<>(List.of("a", "b", "c"));
        List<String> visited = new ArrayList<>();
        String quirk = error(() -> { for (String s : abc) { visited.add(s); if (s.equals("b")) abc.remove(s); } });
        System.out.println("9 removing \"b\" while iterating [a, b, c]: " + quirk + ", list " + abc + ", visited " + visited);

        List<String> safe = new ArrayList<>(List.of("a", "b", "c"));
        safe.removeIf(s -> s.equals("b"));
        String[] backing = {"x", "y"};
        List<String> fixed = Arrays.asList(backing);
        fixed.set(0, "z");
        System.out.println("10 removeIf " + safe + "; Arrays.asList set wrote through to the array " + Arrays.toString(backing)
                + ", add: " + error(() -> fixed.add("w")));
    }
}
```

Output (JDK 25; the same on JDK 21):

```text
1 new int[3] [0, 0, 0], new String[2] [null, null], scores[3]: ArrayIndexOutOfBoundsException: Index 3 out of bounds for length 3
2 storing 42 in a String[] seen as Object[]: ArrayStoreException: java.lang.Integer
3 shift right by one: arraycopy [1, 1, 2, 3, 4], forward loop [1, 1, 1, 1, 1]
4 after editing the clone: original [[99, 2, 3], [4]], copy [[99, 2, 3], [7]], row 0 shared true
5 100 adds: capacities [10, 15, 22, 33, 49, 73, 109], 202 elements copied while growing
6 20,000 adds: at the end shifted 0, at index 0 shifted 199,990,000 (grow copies 42,149 each)
7 removed asha and dev: [ben, chen], shifted 3, get(5): IndexOutOfBoundsException: Index 5 out of bounds for length 2
8 adding while iterating: DynArray ConcurrentModificationException; ArrayList ConcurrentModificationException
9 removing "b" while iterating [a, b, c]: no exception, list [a, c], visited [a, b]
10 removeIf [a, c]; Arrays.asList set wrote through to the array [z, y], add: UnsupportedOperationException
```

What to notice:

- **Lines 1 and 2:** default values, a checked index, and the store check on a covariant array.
- **Line 3:** `arraycopy` handles the overlap; the forward loop smears the first element across the array.
- **Line 4:** the clone is a new outer array (replacing its row 1 did not touch the original) that shares the inner
  rows (writing `copy[0][0]` changed the original).
- **Line 5:** capacities grow by half, and 100 adds copied 202 elements while growing.
- **Line 6:** the growth copies are the same at both ends; inserting at index 0 adds 199,990,000 shifts, which is
  20,000 × 19,999 / 2.
- **Line 7:** removing the first element shifted 3, removing the last shifted 0; `get(5)` fails against `size`.
- **Lines 8 to 10:** a structural change during iteration throws, except in the case line 9 shows; `removeIf` is
  the safe way; `Arrays.asList` writes through but cannot change size.

## Practice and self-review

1. Add `addFirst`, `removeLast` and `indexOf` to `DynArray` and state the cost of each.
2. Add `trimToSize` and `ensureCapacity(int)` to `DynArray`. Count growth copies for 100,000 adds with and without
   `ensureCapacity(100_000)` first.
3. Make the iterator's `remove()` work (it must update `expected` so the loop can continue) and use it to drop every
   learner whose name starts with `"b"`.
4. The Practice room exercise for this lesson asks you to remove many elements from a dynamic array in one pass
   instead of one `remove(i)` at a time, and to count the difference.

Self-review: why does `DynArray` store elements in an `Object[]` rather than an `E[]`, and why is the unchecked cast
in `get` safe?

## References

- [JLS 25, chapter 10: Arrays (fixed length, default values, 0-origin, run-time index checks, ArrayStoreException, shallow clone)](https://docs.oracle.com/javase/specs/jls/se25/html/jls-10.html)
- [ArrayList (JDK 25 API): costs of each operation, initial capacity of ten, ensureCapacity, trimToSize, fail-fast iterators](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/ArrayList.html)
- [ArrayList.java in JDK 25 (DEFAULT_CAPACITY, grow, fastRemove, Itr.hasNext)](https://github.com/openjdk/jdk/blob/jdk-25-ga/src/java.base/share/classes/java/util/ArrayList.java)
- [System.arraycopy (JDK 25 API): overlapping copies, exceptions](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/lang/System.html#arraycopy(java.lang.Object,int,java.lang.Object,int,int))
- [Arrays (JDK 25 API): copyOf, asList](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/Arrays.html)
- [Objects.checkIndex (JDK 25 API, since 9)](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/Objects.html#checkIndex(int,int))
- [JEP 431: Sequenced Collections (Java 21)](https://openjdk.org/jeps/431)
