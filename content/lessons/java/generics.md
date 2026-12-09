**Baseline:** Java 25; everything here behaves the same on Java 21. **Prerequisites:** "Interfaces, inheritance and
polymorphism: default methods, overriding and composition" and "Exceptions: checked and unchecked, try-with-resources,
chaining and what not to catch".

## What you will learn

- Generic classes, records, interfaces and methods: how to write them and how to read signatures from the JDK.
- Bounded type parameters such as `<T extends Comparable<? super T>>`.
- Why a `List<Integer>` is not a `List<Number>`, and how wildcards (`? extends`, `? super`) fix that.
- The rule for choosing a wildcard: read with `extends`, write with `super` (often remembered as "PECS").
- Type erasure: what it removes, and the six things you can't do because of it.
- Raw types and heap pollution: how one unchecked warning becomes a `ClassCastException` far away.

Where this shows up: every collection, `Optional<T>`, `Stream<T>` and `Comparator<T>` is generic. Spring's
`ResponseEntity<T>` and Spring Data's repository interfaces take type arguments. Interviews ask "what is type
erasure?", "what is the difference between `<? extends T>` and `<? super T>`?" and "why can't you create a `new T[]`?".

Generics were added in J2SE 5.0. Oracle's release notes say they allow "a type or method to operate on objects of
various types while providing compile-time type safety".

## Type parameters

A **type parameter** is a placeholder for a type, written in angle brackets. The caller supplies a **type argument**.

```java
record Page<T>(List<T> items, int number) { ... }   // generic record: Page<Course>, Page<String>
static <T> T first(List<T> items) { ... }           // generic method: <T> before the return type
```

- The diamond `new ArrayList<>()` asks the compiler to infer the type arguments. Since Java 7 for ordinary classes,
  and since Java 9 for anonymous classes when the inferred type is denotable (JEP 213).
- Type arguments must be reference types or wildcards (JLS 4.5.1). Use `List<Integer>`, not `List<int>`:

  ```text
  Primitive.java:4: error: unexpected type
      List<int> scores;
           ^
    required: reference
    found:    int
  1 error
  ```

- Names are single capital letters by convention: `T` (type), `E` (element), `K` and `V` (key and value), `R`
  (result).

`Page.map` in the worked example is a generic method inside a generic record: it turns a `Page<Course>` into a
`Page<String>` with any function from course to title.

## Bounded type parameters

`<T extends Bound>` says T must be a subtype of `Bound`, which lets the code call `Bound`'s methods on a T. `extends`
is used for both classes and interfaces here, and several bounds are joined with `&`.

```java
static <T extends Comparable<? super T>> T longest(List<? extends T> items)
```

Read it in pieces: T can be compared with T, or with one of T's supertypes, and the list may hold T or any subtype of
T. The JDK writes `Collections.max` the same way:
`public static <T extends Object & Comparable<? super T>> T max(Collection<? extends T> coll)`.

## Why a `List<Integer>` is not a `List<Number>`

`Integer` is a subtype of `Number`, but Oracle's tutorial puts it plainly: "List<Integer> is not a subtype of
List<Number> and, in fact, these two types are not related." If it were, you could add a `Double` to a list of
integers through the `List<Number>` reference. So javac refuses:

```text
Invariant.java:6: error: incompatible types: List<Integer> cannot be converted to List<Number>
    List<Number> numbers = scores;
                           ^
1 error
```

Arrays work the other way: a `String[]` **is** an `Object[]`, and the check moves to run time. Line 7 of the worked
example stores an `Integer` through an `Object[]` that is really a `String[]`, and gets an `ArrayStoreException`.
Generics catch the same mistake at compile time.

## Wildcards

A wildcard type argument relaxes the relationship (JLS 4.5.1 defines which wildcard "contains" which type):

```mermaid
flowchart BT
    accTitle: How wildcard types relate
    accDescr: List of Integer is a subtype of List of question-mark extends Number and of List of question-mark super Integer. List of Number is a subtype of both too. List of Object is a subtype of List of question-mark super Integer. Both wildcard types are subtypes of List of question-mark. List of Integer and List of Number are not related to each other.
    LI["List#lt;Integer#gt;"] --> EN["List#lt;? extends Number#gt;"]
    LN["List#lt;Number#gt;"] --> EN
    LI --> SI["List#lt;? super Integer#gt;"]
    LN --> SI
    LO["List#lt;Object#gt;"] --> SI
    EN --> Q["List#lt;?#gt;"]
    SI --> Q
```

An arrow means "is a subtype of". There is no arrow between `List<Integer>` and `List<Number>`.

- **`List<? extends Number>`**: a list of some unknown subtype of `Number`. You can **read** `Number`s from it.
  You can't add to it (other than `null`), because the compiler doesn't know which subtype the list really holds:

  ```text
  Extends.java:6: error: incompatible types: int cannot be converted to CAP#1
          values.add(90);
                     ^
    where CAP#1 is a fresh type-variable:
      CAP#1 extends Number from capture of ? extends Number
  Note: Some messages have been simplified; recompile with -Xdiags:verbose to get full output
  1 error
  ```

  `CAP#1` is the compiler's name for "the unknown type behind this `?`".
- **`List<? super Integer>`**: a list of `Integer` or one of its supertypes. You can **add** `Integer`s to it.
  Reading gives you only `Object`.
- **`List<?>`**: a list of something. Use it when the code needs no element type, such as `size()`.

**Choosing.** Oracle's wildcard guidelines say: an "in" variable (one that provides data to the code) "is defined
with an upper bounded wildcard, using the extends keyword", and an "out" variable (one that receives data) "is
defined with a lower bounded wildcard, using the super keyword". When the code both reads and writes it, use no
wildcard. People often shorten this to **PECS: producer `extends`, consumer `super`**. The JDK's `Collections.copy`
follows it exactly:

```java
public static <T> void copy(List<? super T> dest, List<? extends T> src)
```

Line 4 of the worked example copies the same `List<Integer>` into a `List<Number>` and a `List<Object>` with one
`copyInto` method written the same way. Use wildcards in parameters; don't put them in return types, where every
caller would have to deal with them.

## Type erasure

Generics are checked by the compiler and then erased. Type erasure "is a mapping from types (possibly including
parameterized types and type variables) to types (that are never parameterized types or type variables)" (JLS 4.6).
`List<String>` and `List<Integer>` both become `List`, and `T` becomes its bound (`Object` when it has none). The
compiler inserts casts where values come out. Line 5 of the worked example shows that a `List<String>` and a
`List<Integer>` have the same class at run time.

Erasure explains the restrictions. All of these are compile errors:

```text
Restrictions.java:4: error: non-static type variable T cannot be referenced from a static context
    static T shared;
           ^
Restrictions.java:5: error: generic array creation
    T[] items = new T[10];
                ^
Restrictions.java:6: error: unexpected type
    T make() { return new T(); }
                          ^
  required: class
  found:    type parameter T
  where T is a type-variable:
    T extends Object declared in class Restrictions
Restrictions.java:7: error: Object cannot be safely cast to List<String>
    boolean check(Object o) { return o instanceof List<String>; }
                                     ^
4 errors
```

| You can't | Because | Do this instead |
|---|---|---|
| use `T` in a static field or method of the class | one static field is shared by every `Page<...>` (JLS 6.5.5.1) | make the static method generic itself: `static <U> ...` |
| create `new T[n]` | array creation needs a reifiable type (JLS 15.10.1); `T[]` is not one | use a `List<T>`, or pass a `Class<T>` or an `IntFunction<T[]>` |
| call `new T()` | at run time there is no T to construct | pass a `Supplier<T>` |
| test `o instanceof List<String>` from an `Object` | the element type is gone at run time (JLS 15.20.2) | test `instanceof List<?>` and check the elements |
| overload `save(List<String>)` and `save(List<Integer>)` | both erase to `save(List)` | give them different names |
| use a primitive type argument | type arguments are reference types | use the wrapper type |

The overload attempt gives:

```text
Clash.java:5: error: name clash: save(List<Integer>) and save(List<String>) have the same erasure
    void save(List<Integer> ids) { }
         ^
1 error
```

**The `Class<T>` token.** When the code needs the type at run time, pass it in. `onlyOfType(items, Integer.class)` in
the worked example uses `type.isInstance` and `type.cast` to filter a mixed list (line 6).

## Raw types and heap pollution

A **raw type** is a generic type used without type arguments, such as plain `List`. The JLS says "The use of raw
types is allowed only as a concession to compatibility of legacy code" (4.8). A raw type switches the checks off, and
javac only warns:

```text
Raw.java:6: warning: [rawtypes] found raw type: List
        List raw = names;
        ^
  missing type arguments for generic class List<E>
  where E is a type-variable:
    E extends Object declared in interface List
Raw.java:7: warning: [unchecked] unchecked call to add(E) as a member of the raw type List
        raw.add(42);
               ^
  where E is a type-variable:
    E extends Object declared in interface List
2 warnings
```

Without `-Xlint`, javac prints only a short note ("Raw.java uses unchecked or unsafe operations"). After that code
runs, a `List<String>` holds an `Integer`. The JLS calls this **heap pollution**: "a variable of a parameterized type
will refer to an object that is not of that parameterized type" (4.12.2). Nothing fails when the `42` goes in. The
`ClassCastException` comes later, at the cast the compiler inserted where a `String` is read (line 8 of the worked
example). Treat unchecked warnings as errors, and compile with `-Xlint:all`.

`@SafeVarargs` is the one place you promise the compiler that a generic varargs method does not pollute the heap.
It is allowed on static, final and private methods and on constructors (JLS 9.6.4.7); private instance methods were
added in Java 9 (JEP 213).

## Common mistakes

- Using raw types, or ignoring the "unchecked or unsafe operations" note.
- Expecting a `List<Integer>` to be accepted where a `List<Number>` is required: use `List<? extends Number>`.
- Adding to a `List<? extends T>`, or reading `T` from a `List<? super T>`.
- Returning wildcard types such as `List<? extends Course>` from public methods.
- Writing `<T extends Comparable<T>>` where `<T extends Comparable<? super T>>` is needed, which rejects a subclass
  that inherits `compareTo` from its parent.
- Trying to recover `T` at run time with reflection on the object instead of passing a `Class<T>`.

## Worked example

`Generics.java` maps a generic page of courses, finds the longest course with a bounded method, averages and copies
with wildcards, shows erasure, filters with a class token, and ends with heap pollution.

```java
import java.util.ArrayList;
import java.util.List;
import java.util.function.Function;

public class Generics {
    // A generic record: one page of results of any type T.
    record Page<T>(List<T> items, int number) {
        // A generic method on a generic type: turn a Page<T> into a Page<R>.
        <R> Page<R> map(Function<? super T, ? extends R> f) {
            List<R> out = new ArrayList<>();
            for (T item : items) out.add(f.apply(item));
            return new Page<>(out, number);
        }
    }

    record Course(String title, int minutes) implements Comparable<Course> {
        public int compareTo(Course other) { return Integer.compare(minutes, other.minutes); }
    }

    // A bounded type parameter: T must be comparable to itself (or to a supertype of itself).
    static <T extends Comparable<? super T>> T longest(List<? extends T> items) {
        T best = items.get(0);
        for (T item : items) if (item.compareTo(best) > 0) best = item;
        return best;
    }

    // An upper-bounded wildcard: read Numbers from a list of any Number subtype.
    static double average(List<? extends Number> values) {
        double sum = 0;
        for (Number n : values) sum += n.doubleValue();
        return values.isEmpty() ? 0 : sum / values.size();
    }

    // Producer extends, consumer super: read T from src, write T into dest.
    static <T> void copyInto(List<? super T> dest, List<? extends T> src) {
        for (T item : src) dest.add(item);
    }

    // Erasure removes T at run time, so pass a Class<T> when the code needs the type.
    static <T> List<T> onlyOfType(List<?> items, Class<T> type) {
        List<T> out = new ArrayList<>();
        for (Object o : items) if (type.isInstance(o)) out.add(type.cast(o));
        return out;
    }

    @SuppressWarnings({"rawtypes", "unchecked"})   // this method shows what the warnings are for
    static void pollute(List<String> names) {
        List raw = names;          // a raw type turns off the checks
        raw.add(42);               // compiles, with an unchecked warning
    }

    public static void main(String[] args) {
        Page<Course> page = new Page<>(List.of(new Course("Streams", 40), new Course("Records", 25), new Course("Generics", 55)), 1);
        Page<String> titles = page.map(Course::title);
        System.out.println("1 " + titles);
        System.out.println("2 longest: " + longest(page.items()));

        List<Integer> scores = List.of(70, 85, 90);
        List<Double> ratings = List.of(4.5, 3.0);
        System.out.println("3 average of Integers " + average(scores) + ", of Doubles " + average(ratings));

        List<Number> numbers = new ArrayList<>(List.of(1.5));
        List<Object> objects = new ArrayList<>(List.of("start"));
        copyInto(numbers, scores);
        copyInto(objects, scores);
        System.out.println("4 copied into List<Number> " + numbers + " and List<Object> " + objects);

        List<String> a = new ArrayList<>();
        List<Integer> b = new ArrayList<>();
        System.out.println("5 same class at run time: " + (a.getClass() == b.getClass()) + " (" + a.getClass().getName() + ")");

        List<Object> mixed = List.of("Java", 21, "Spring", 3.5, 25);
        System.out.println("6 only Integers: " + onlyOfType(mixed, Integer.class) + ", only Strings: " + onlyOfType(mixed, String.class));

        Object[] array = new String[1];          // arrays are covariant: checked at run time
        try {
            array[0] = 1;
        } catch (ArrayStoreException e) {
            System.out.println("7 array: ArrayStoreException: " + e.getMessage());
        }

        List<String> names = new ArrayList<>(List.of("Asha"));
        pollute(names);
        System.out.println("8 the list now holds " + names + ", size " + names.size());
        try {
            String second = names.get(1);        // the cast the compiler inserted fails here
            System.out.println(second);
        } catch (ClassCastException e) {
            System.out.println("  reading it as a String: ClassCastException");
        }
    }
}
```

Output on JDK 25 (the same on JDK 21):

```text
1 Page[items=[Streams, Records, Generics], number=1]
2 longest: Course[title=Generics, minutes=55]
3 average of Integers 81.66666666666667, of Doubles 3.75
4 copied into List<Number> [1.5, 70, 85, 90] and List<Object> [start, 70, 85, 90]
5 same class at run time: true (java.util.ArrayList)
6 only Integers: [21, 25], only Strings: [Java, Spring]
7 array: ArrayStoreException: java.lang.Integer
8 the list now holds [Asha, 42], size 2
  reading it as a String: ClassCastException
```

What to notice:

- **Line 1:** `map(Course::title)` turned a `Page<Course>` into a `Page<String>`.
- **Line 3:** one `average` accepts both a `List<Integer>` and a `List<Double>`, thanks to `? extends Number`.
- **Line 4:** one `copyInto` writes into a `List<Number>` and a `List<Object>`, thanks to `? super T`.
- **Line 5:** `true`: the type arguments are gone at run time.
- **Line 7:** the array accepted the assignment at compile time and failed at run time.
- **Line 8:** the `Integer` sat in the `List<String>` without complaint until it was read as a `String`.

## Practice and self-review

1. Write `static <T> T last(List<? extends T> items)` and call it with a `List<Course>` and a `List<String>`.
2. Change `copyInto` to take `List<T> dest`. Which call on line 4 stops compiling, and why?
3. Replace `onlyOfType` with a version that takes no `Class<T>`. Why can't it work?
4. The Practice room exercise for this lesson asks you to write a generic in-memory repository.

Self-review: can you explain why `new T[10]` does not compile, in one sentence?

## References

- [J2SE 5.0 new features: generics](https://docs.oracle.com/javase/1.5.0/docs/relnotes/features.html)
- [Java SE 7 language enhancements: type inference for generic instance creation (the diamond)](https://docs.oracle.com/javase/7/docs/technotes/guides/language/type-inference-generic-instance-creation.html)
- [What's New in JDK 9: JEP 213, the diamond with anonymous classes and @SafeVarargs on private methods](https://docs.oracle.com/javase/9/whatsnew/toc.htm)
- [JLS 25, chapter 4: 4.5.1 type arguments and wildcards, 4.6 type erasure, 4.7 reifiable types, 4.8 raw types, 4.12.2 heap pollution](https://docs.oracle.com/javase/specs/jls/se25/html/jls-4.html)
- [JLS 25, chapter 6: 6.5.5.1 type parameters in a static context](https://docs.oracle.com/javase/specs/jls/se25/html/jls-6.html)
- [JLS 25, chapter 9: 9.6.4.7 @SafeVarargs](https://docs.oracle.com/javase/specs/jls/se25/html/jls-9.html)
- [JLS 25, chapter 15: 15.10.1 array creation, 15.20.2 instanceof](https://docs.oracle.com/javase/specs/jls/se25/html/jls-15.html)
- [The Java Tutorials: Wildcards and Subtyping](https://docs.oracle.com/javase/tutorial/java/generics/subtyping.html)
- [The Java Tutorials: Guidelines for Wildcard Use](https://docs.oracle.com/javase/tutorial/java/generics/wildcardGuidelines.html)
- [The Java Tutorials: Restrictions on Generics](https://docs.oracle.com/javase/tutorial/java/generics/restrictions.html)
- [Collections (JDK 25 API): copy and max signatures](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/Collections.html)
