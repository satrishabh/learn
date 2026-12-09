**Baseline:** Java 25; everything here also works on Java 21. **Prerequisites:** "Stacks, queues and deques: a
circular deque by hand, ArrayDeque over Stack, and monotonic stacks and queues" in this topic, and the `equals` and
`hashCode` contract from "Collections: choosing List, Set, Map and Deque, equality and immutability" in the Java topic.

## What you will learn

- How a hash table turns a key into an array index, and why lookups are O(1) only on average.
- How to build a hash map with separate chaining: buckets, `put`, `get`, `remove`, the load factor and resizing.
- What `java.util.HashMap` does on top of that: spreading the hash, power-of-two tables, and turning crowded buckets
  into trees.
- How `hashCode` and `equals` decide whether a map is fast, slow or wrong: colliding hash codes, composite keys and
  mutable keys.

Where this shows up: `HashMap` and `HashSet` are the most used collections after `ArrayList`. Counting lesson views,
caching results, removing duplicates and grouping progress rows all rely on them. Interviews ask how `HashMap` works
inside, and production bugs come from keys whose `hashCode` is poor or changes.

## From key to bucket

A hash table keeps entries in an array of **buckets**. To find a key's bucket, it computes the key's `hashCode()`
(an `int`) and maps it to an index. Equal keys must land in the same bucket, which is why the `Object` contract says
equal objects must have equal hash codes. Unequal keys may share a hash code, or land in the same bucket anyway: a
**collision**. A hash table must handle collisions, and its speed depends on how few there are.

**Separate chaining** keeps a small linked list in each bucket. A lookup goes to one bucket and walks its list,
comparing keys with `equals`. If keys are spread evenly, each list holds about `size / buckets` entries, so `get`,
`put` and `remove` are O(1) on average. If every key lands in the same bucket, they are O(n).

```mermaid
flowchart LR
    accTitle: A hash map with separate chaining
    accDescr: The key's hashCode is spread by mixing its high bits into its low bits, then masked with the table length minus one to get a bucket index. Each bucket in the array holds a linked list of entries. A lookup goes to one bucket and compares the stored hash and then the key with equals along that list.
    K["key"] --> H["hashCode()"] --> S["spread: h ^ (h >>> 16)"] --> I["index: hash & (length - 1)"]
    I --> B2["bucket 2"]
    B2 --> E1["entry: arrays → 2"] --> E2["entry: graphs → 9"]
    B0["bucket 0: empty"]
    B1["bucket 1: entry: trees → 6"]
```

## Build a chained hash map

The worked example's `ChainedMap<K, V>` works like `HashMap`, without the trees:

- **Index.** The table length is always a power of two, so `hash & (length - 1)` gives the same index as a remainder,
  without a division and never negative.
- **Spread.** Before indexing, the hash is mixed with its own high half: `h ^ (h >>> 16)`. The mask keeps only the low
  bits, so without this, hash codes that differ only in the high bits would all share a bucket. Line 4 shows 16 such
  hash codes landing in 1 bucket without spreading and in 16 with it.
- **Compare cheaply first.** Each entry stores its hash. A lookup compares the stored `int` first and calls `equals`
  only when the hashes match.
- **Put replaces.** `put` with a key that is already there replaces the value and returns the old one, without
  changing the size (line 1).
- **Resize.** When the size goes over 0.75 of the table length (the **load factor**), the table doubles and every
  entry moves to its bucket in the new table. A resize is O(n), but doubling makes `put` O(1) amortised, as it did
  for `ArrayList`. Line 2 shows 100 puts growing the table 16, 32, 64, 128, 256 and moving 184 entries in total.

Line 3 shows what the average hides. 1,000 lookups of `Integer` keys looked at 1,000 entries, one per lookup. The
same lookups with a key class whose `hashCode` always returns 42 put all 1,000 entries in one bucket and looked at
500,500, which is 1,000 × 1,001 / 2: each lookup became a linear search.

## What java.util.HashMap adds

The JDK 25 `HashMap` source has the same design, with these constants and rules:

- The default constructor uses an initial capacity of 16 and a load factor of 0.75. The documentation calls 0.75 "a
  good tradeoff between time and space costs". The table itself is only allocated on the first `put`.
- The hash is spread with `(h = key.hashCode()) ^ (h >>> 16)` and the index is `(n - 1) & hash`, as above.
- **Treeified bins.** When a bucket's list reaches 8 entries (`TREEIFY_THRESHOLD`), `HashMap` turns it into a
  red-black tree, but only if the table already has at least 64 buckets (`MIN_TREEIFY_CAPACITY`); a smaller table is
  resized instead. When a resize splits a tree into bins of 6 or fewer entries (`UNTREEIFY_THRESHOLD`), they become
  lists again. The documentation describes
  why: "using many keys with the same hashCode() is a sure way to slow down performance of any hash table", and
  "when keys are Comparable, this class may use comparison order among keys to help break ties".

Lines 5 and 6 show that last sentence at work. They put 1,000 keys with the same hash code into a real `HashMap` and
count the calls one `get` makes:

- With `Comparable` keys, the bucket is a tree ordered by `compareTo`, and the lookup took 9 `compareTo` calls: one path
  down a balanced tree, O(log n).
- With keys that are not `Comparable`, the tree has no order to search by. The source's `find` then searches one
  subtree and, if that fails, the other, so the lookup made hundreds of `equals` calls. The exact number depends on
  `System.identityHashCode`, which the tree uses to break ties, so it changes between runs and JDKs.

Trees are a defence against bad or hostile keys, not a reason to write a poor `hashCode`.

Two more facts to use at work:

- **Size it.** "If many mappings are to be stored", creating the map large enough avoids repeated rehashing.
  `new HashMap<>(n)` takes a capacity, not an entry count: the source rounds it up to a power of two, so
  `new HashMap<>(1000)` gets 1,024 buckets and resizes on the 769th entry (1,024 × 0.75 = 768).
  `HashMap.newHashMap(expectedMappings)` (since Java 19) sizes the map so that many entries fit without a resize;
  `newHashMap(1000)` held 1,000 entries in 2,048 buckets. (These bucket counts were read from the private `table`
  field with `--add-opens java.base/java.util=ALL-UNNAMED`, on JDK 25.)
- **No order.** `HashMap` "makes no guarantees as to the order of the map", and the order can change when the table
  grows. Use `LinkedHashMap` for insertion order or `TreeMap` for sorted keys.

## hashCode and equals in practice

The contract is in the Java topic's collections lesson; here is what it means for a hash table:

- **Equal keys, equal hash codes.** If you override `equals` and not `hashCode`, two equal keys usually land in
  different buckets, and `get` with an equal key misses.
- **Unequal keys should usually differ.** The contract allows equal hash codes for unequal objects, but the
  `Object.hashCode` documentation notes that distinct results "may improve the performance of hash tables". Line 3 is
  the extreme case.
- **Use what Java generates.** A record's `equals` and `hashCode` come from its components (records are standard since
  Java 16, JEP 395). The record documentation says the algorithm is "unspecified and is subject to change", so never
  store or depend on the numbers. For a normal class, `Objects.hash(a, b, c)` combines fields as
  `Arrays.hashCode` does.
- **Keep keys immutable.** A key's hash code is used when the entry is stored. If a field that `hashCode` reads
  changes afterwards, the entry stays in its old bucket. Line 7 changes a learner's email after using the learner
  as a key: `get` returns `null` and `containsKey` returns `false`, yet the entry is still there and iteration finds
  it. Use records or other immutable keys, or remove the entry before changing the key and put it back after.

## Common mistakes

- Overriding `equals` without `hashCode`, or the other way round.
- A `hashCode` that ignores most of the fields `equals` uses, so many keys collide.
- Mutating a key while it is in a map or set.
- Passing an expected entry count to `new HashMap<>(n)` and expecting no resize; use `HashMap.newHashMap(n)`.
- Relying on `HashMap` iteration order, or on the value of a record's `hashCode`.
- Calling `HashMap` lookups "always O(1)": they are expected O(1) with a good hash, and worse with collisions.

## Worked example

`HashTables.java` builds `ChainedMap<K, V>` and counts entries looked at and entries moved by resizes, shows why the
hash is spread, counts the calls a real `HashMap` makes in a bucket of colliding keys, and loses an entry by changing
its key.

```java
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;

public class HashTables {
    // A hash table with separate chaining: an array of buckets, each a singly linked list of entries.
    static final class ChainedMap<K, V> {
        private static final class Entry<K, V> {
            final K key;
            final int hash;
            V value;
            Entry<K, V> next;

            Entry(K key, int hash, V value, Entry<K, V> next) { this.key = key; this.hash = hash; this.value = value; this.next = next; }
        }

        private Entry<K, V>[] table = newTable(16);      // the length is always a power of two
        private int size;
        long visited, rehashed;                          // entries looked at during lookups; entries moved by resizes
        final List<Integer> sizes = new ArrayList<>(List.of(16));

        @SuppressWarnings({"unchecked", "rawtypes"})          // Java cannot create a generic array directly
        private static <K, V> Entry<K, V>[] newTable(int n) { return (Entry<K, V>[]) new Entry[n]; }

        static int spread(Object key) {                  // mix the high bits into the low bits, as HashMap does
            int h = key.hashCode();
            return h ^ (h >>> 16);
        }

        private int index(int hash) { return hash & (table.length - 1); }   // same as hash mod length, for a power of two

        V get(K key) {                                   // expected O(1); O(n) if every key lands in one bucket
            int hash = spread(key);
            for (Entry<K, V> e = table[index(hash)]; e != null; e = e.next) {
                visited++;
                if (e.hash == hash && Objects.equals(e.key, key)) return e.value;   // cheap int test before equals
            }
            return null;
        }

        V put(K key, V value) {
            Objects.requireNonNull(key);
            int hash = spread(key);
            int i = index(hash);
            for (Entry<K, V> e = table[i]; e != null; e = e.next) {
                if (e.hash == hash && e.key.equals(key)) {
                    V old = e.value;
                    e.value = value;                     // same key: replace the value, size unchanged
                    return old;
                }
            }
            table[i] = new Entry<>(key, hash, value, table[i]);
            if (++size > table.length * 3 / 4) resize(); // load factor 0.75
            return null;
        }

        V remove(K key) {
            int hash = spread(key);
            int i = index(hash);
            Entry<K, V> prev = null;
            for (Entry<K, V> e = table[i]; e != null; prev = e, e = e.next) {
                if (e.hash == hash && e.key.equals(key)) {
                    if (prev == null) table[i] = e.next; else prev.next = e.next;
                    size--;
                    return e.value;
                }
            }
            return null;
        }

        private void resize() {                          // double, then move every entry to its new bucket
            Entry<K, V>[] old = table;
            table = newTable(old.length * 2);
            for (Entry<K, V> head : old) {
                for (Entry<K, V> e = head; e != null; ) {
                    Entry<K, V> next = e.next;
                    int i = index(e.hash);               // the stored hash is reused, not recomputed
                    e.next = table[i];
                    table[i] = e;
                    rehashed++;
                    e = next;
                }
            }
            sizes.add(table.length);
        }

        int size() { return size; }

        int bucketsUsed() {
            int used = 0;
            for (Entry<K, V> head : table) if (head != null) used++;
            return used;
        }
    }

    record Slug(String value) { }                        // a record: equals and hashCode come from its components

    static final class SameHash {                        // a key whose hashCode is the same for every value
        final int id;

        SameHash(int id) { this.id = id; }

        @Override public boolean equals(Object o) { equalsCalls++; return o instanceof SameHash s && s.id == id; }
        @Override public int hashCode() { return 42; }
    }

    static long compares, equalsCalls;

    static final class SameHashComparable implements Comparable<SameHashComparable> {
        final int id;

        SameHashComparable(int id) { this.id = id; }

        @Override public boolean equals(Object o) { equalsCalls++; return o instanceof SameHashComparable s && s.id == id; }
        @Override public int hashCode() { return 42; }
        @Override public int compareTo(SameHashComparable other) { compares++; return Integer.compare(id, other.id); }
    }

    static final class Learner {                         // mutable, and its hashCode depends on the mutable field
        String email;

        Learner(String email) { this.email = email; }

        @Override public boolean equals(Object o) { return o instanceof Learner l && l.email.equals(email); }
        @Override public int hashCode() { return email.hashCode(); }
    }

    public static void main(String[] args) {
        ChainedMap<Slug, Integer> steps = new ChainedMap<>();
        steps.put(new Slug("arrays"), 2);
        steps.put(new Slug("linked-lists"), 3);
        Integer old = steps.put(new Slug("arrays"), 20);
        Integer removed = steps.remove(new Slug("linked-lists"));
        System.out.println("1 put twice for arrays: old value " + old + ", get " + steps.get(new Slug("arrays"))
                + "; removed linked-lists " + removed + ", get now " + steps.get(new Slug("linked-lists")) + ", size " + steps.size());

        ChainedMap<Integer, Integer> grow = new ChainedMap<>();
        for (int i = 0; i < 100; i++) grow.put(i, i);
        System.out.println("2 100 puts: table sizes " + grow.sizes + ", entries moved by resizes " + grow.rehashed);

        ChainedMap<Integer, Integer> good = new ChainedMap<>();
        ChainedMap<SameHash, Integer> bad = new ChainedMap<>();
        for (int i = 0; i < 1_000; i++) { good.put(i, i); bad.put(new SameHash(i), i); }
        for (int i = 0; i < 1_000; i++) { good.get(i); bad.get(new SameHash(i)); }
        System.out.printf(Locale.ROOT, "3 1,000 gets: Integer keys visited %,d entries in %,d buckets; same-hash keys visited %,d in %,d bucket%n",
                good.visited, good.bucketsUsed(), bad.visited, bad.bucketsUsed());

        Set<Integer> raw = new HashSet<>(), mixed = new HashSet<>();
        for (int i = 0; i < 16; i++) {
            int h = i << 16;                             // hash codes that differ only above bit 15
            raw.add(h & 15);
            mixed.add((h ^ (h >>> 16)) & 15);
        }
        System.out.println("4 16 hash codes i << 16 in 16 buckets: without spreading " + raw.size() + " bucket, with spreading " + mixed.size());

        Map<SameHashComparable, Integer> tree = new HashMap<>();
        for (int i = 0; i < 1_000; i++) tree.put(new SameHashComparable(i), i);
        compares = 0;
        equalsCalls = 0;
        Integer found = tree.get(new SameHashComparable(777));
        System.out.println("5 java.util.HashMap, 1,000 Comparable keys with one hashCode: get found " + found + " after "
                + compares + " compareTo and " + equalsCalls + " equals calls");
        Map<SameHash, Integer> plain = new HashMap<>();
        for (int i = 0; i < 1_000; i++) plain.put(new SameHash(i), i);
        equalsCalls = 0;
        found = plain.get(new SameHash(777));
        System.out.println("6 the same with keys that are not Comparable: get found " + found + " after " + equalsCalls + " equals calls");

        Map<Learner, String> progress = new HashMap<>();
        Learner asha = new Learner("asha@example.com");
        progress.put(asha, "lesson 4");
        asha.email = "asha@example.org";                 // changes the hashCode while the key is in the map
        System.out.println("7 after changing the key: get " + progress.get(asha) + ", containsKey " + progress.containsKey(asha)
                + ", size " + progress.size() + ", found by iterating " + progress.keySet().stream().anyMatch(k -> k == asha));
    }
}
```

Output (JDK 25; the same on JDK 21 except line 6, whose count changes between runs and JDKs):

```text
1 put twice for arrays: old value 2, get 20; removed linked-lists 3, get now null, size 1
2 100 puts: table sizes [16, 32, 64, 128, 256], entries moved by resizes 184
3 1,000 gets: Integer keys visited 1,000 entries in 1,000 buckets; same-hash keys visited 500,500 in 1 bucket
4 16 hash codes i << 16 in 16 buckets: without spreading 1 bucket, with spreading 16
5 java.util.HashMap, 1,000 Comparable keys with one hashCode: get found 777 after 9 compareTo and 11 equals calls
6 the same with keys that are not Comparable: get found 777 after <varies; 853 equals calls when this was written>
7 after changing the key: get null, containsKey false, size 1, found by iterating true
```

What to notice:

- **Line 1:** `put` with an existing key replaced the value and returned the old one; `remove` returned the value.
- **Line 2:** the table doubled four times for 100 entries; the moves add up to O(n) over all the puts.
- **Line 3:** the same 1,000 lookups looked at 1,000 entries with good hash codes and 500,500 with one shared hash
  code.
- **Line 4:** without spreading, hash codes that differ only in their high bits share one bucket.
- **Lines 5 and 6:** a treeified bucket is fast to search with `Comparable` keys and not much help without them.
- **Line 7:** a key changed after `put` can no longer be found by lookup, although it is still in the map.

## Practice and self-review

1. Add `containsKey` and a `keys()` method to `ChainedMap`, and make `put` accept a `null` key the way `HashMap` does
   (it uses hash 0).
2. Count the longest bucket in `ChainedMap` after 100,000 random `Integer` puts, and compare it with the average.
3. Change the resize threshold to a load factor of 0.5 and of 1.0. Count entries looked at for 100,000 gets and the
   final table length for each.
4. The Practice room exercise for this lesson asks you to compare hash codes for a two-part key (learner and lesson)
   by counting distinct hash codes and the longest bucket.

Self-review: why does `HashMap` keep its table length a power of two, and what would go wrong with
`hash % length` for a negative hash code?

For interview questions on the same internals, see "Collections internals: how HashMap works" in the Java Interviews
topic.

## References

- [HashMap (JDK 25 API): constant-time get and put with a good hash, default capacity 16 and load factor 0.75, same hashCode warning, Comparable tie-breaking, no order, newHashMap since 19](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/HashMap.html)
- [HashMap.java in JDK 25 (hash spreading, (n - 1) & hash, TREEIFY_THRESHOLD, UNTREEIFY_THRESHOLD, MIN_TREEIFY_CAPACITY, TreeNode.find, tieBreakOrder)](https://github.com/openjdk/jdk/blob/jdk-25-ga/src/java.base/share/classes/java/util/HashMap.java)
- [Object.hashCode (JDK 25 API): the general contract](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/lang/Object.html#hashCode())
- [Record.hashCode (JDK 25 API): derived from the components; the algorithm is unspecified](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/lang/Record.html#hashCode())
- [Objects.hash (JDK 25 API)](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/Objects.html#hash(java.lang.Object...))
- [JEP 395: Records (Java 16)](https://openjdk.org/jeps/395)
