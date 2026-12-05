**Baseline:** Java 21. **Prerequisites:** using `List<String>` and similar types.

Generics questions separate developers who use the collections API from those who can design one. The key ideas
are type erasure, invariance and wildcards.

## Type erasure

Generics are checked by the compiler and then **erased**: at run time a `List<String>` and a `List<Integer>` are
both just `List`. The compiler inserts casts where needed. Consequences you should be able to list:

- You can't write `new T()` or `new T[10]`. Pass a `Class<T>` or a `Supplier<T>` when you need to create
  instances.
- `x instanceof List<String>` compiles only when the compiler can prove the type argument from `x`'s static type
  (Java 16+, JEP 394). It's allowed for a `Collection<String> x`, because the run-time check is just "is it a
  `List`". For an `Object x` it's an error ("Object cannot be safely cast to List<String>"), because the `String`
  part can't be checked at run time. Test against `List<?>` instead.
- You can't use primitives as type arguments: `List<int>` is not allowed, so values are boxed to `Integer`.
- Two methods that differ only in type arguments, such as `f(List<String>)` and `f(List<Integer>)`, clash after
  erasure and don't compile.
- A static field is shared by every parameterisation, so it can't use the class's type parameter.

Erasure was chosen so that generic code could run alongside pre-Java 5 code (**migration compatibility**).

## Invariance, and why arrays are different

`Integer` is a subtype of `Number`, but `List<Integer>` is **not** a subtype of `List<Number>`. If it were, you
could add a `Double` to a list of integers through the `List<Number>` view. Generics are invariant so that this
error is caught at compile time.

Arrays are **covariant**: `Integer[]` is a subtype of `Number[]`. The check moves to run time, so storing the
wrong type throws `ArrayStoreException`. That's one reason to prefer lists to arrays in APIs.

## Wildcards and PECS

- `? extends T`: some unknown subtype of `T`. You can **read** `T` values from it, but you can't add anything
  except `null`. Use it for a **producer** of values.
- `? super T`: some unknown supertype of `T`. You can **add** `T` values, but you can only read them as `Object`.
  Use it for a **consumer** of values.

**PECS: Producer `extends`, Consumer `super`.** `Collections.copy` shows it:

```java
public static <T> void copy(List<? super T> dest, List<? extends T> src)
```

The source produces `T` values and the destination consumes them. This signature lets you copy a
`List<Integer>` into a `List<Number>`.

## Bounded type parameters

`<T extends Comparable<? super T>>` means "a `T` that can be compared to itself or to one of its supertypes". The
`? super T` part lets the method accept a type whose `compareTo` is inherited from a parent class.

## Raw types and heap pollution

A raw `List` (no type argument) turns off the checks, and the compiler only warns. A wrong element then fails
later, far from the cause, with a `ClassCastException`. Never use raw types in new code, and don't suppress
unchecked warnings without a comment explaining why the cast is safe.

## Worked example

Save as `GenericsDemo.java`.

```java
import java.util.*;

public class GenericsDemo {
    static double sum(Collection<? extends Number> numbers) {    // producer
        double total = 0;
        for (Number n : numbers) total += n.doubleValue();
        return total;
    }

    static void addDefaults(List<? super Integer> target) {     // consumer
        target.add(0);
        target.add(1);
    }

    static <T extends Comparable<? super T>> T max(List<? extends T> items) {
        T best = items.get(0);              // assumes a non-empty list
        for (T item : items) {
            if (item.compareTo(best) > 0) best = item;
        }
        return best;
    }

    public static void main(String[] args) {
        System.out.println(sum(List.of(1, 2, 3)) + " " + sum(List.of(1.5, 2.5)));

        List<Number> numbers = new ArrayList<>();
        List<Object> objects = new ArrayList<>();
        addDefaults(numbers);
        addDefaults(objects);
        System.out.println(numbers + " " + objects);

        System.out.println(max(List.of("pear", "apple", "plum")));

        Object[] array = new String[1];
        try {
            array[0] = 42;
        } catch (ArrayStoreException e) {
            System.out.println("ArrayStoreException");
        }

        System.out.println(new ArrayList<String>().getClass() == new ArrayList<Integer>().getClass());
    }
}
```

Run `java GenericsDemo.java`. Expected output:

```text
6.0 4.0
[0, 1] [0, 1]
plum
ArrayStoreException
true
```

The last line is erasure: both lists have the same run-time class.

## Interview questions

**Q: If generics are erased, how does Jackson's `TypeReference` know the full type?**
Erasure removes type arguments from objects, not from class declarations. An anonymous subclass such as
`new TypeReference<Map<String, List<Integer>>>() {}` records its superclass's type arguments in the class file, and
`getClass().getGenericSuperclass()` returns them as a `ParameterizedType`:
`java.util.Map<java.lang.String, java.util.List<java.lang.Integer>>`. This is the "super type token" pattern.

**Q: Why doesn't `new List<String>[10]` compile?**
javac reports "generic array creation". An array checks its element type at run time, but erasure leaves only
`List` to check, so the array couldn't stop a `List<Integer>` being stored in it. Use `List<List<String>>`.

**Q: What warning does `static void all(List<String>... lists)` produce, and what does `@SafeVarargs` promise?**
"Possible heap pollution from parameterized vararg type List<String>", with `-Xlint:unchecked`; by default javac
prints only the note "uses unchecked or unsafe operations". Varargs are passed as an array, which can't check the
type argument. `@SafeVarargs` is your promise that the method neither stores into that array nor lets it
escape. It is allowed only where the method can't be overridden: static, final and (since Java 9) private methods,
and constructors.

**Q: What is a bridge method?**
A synthetic method javac adds so that overriding still works after erasure. A record
`Money implements Comparable<Money>` declares `compareTo(Money)`, but the erased interface method is
`compareTo(Object)`. The compiler adds a `compareTo(Object)` bridge (`Method.isBridge()` is true) that casts and
calls yours. Bridges show up in stack traces and reflection.

**Q: What's the difference between `List<?>`, `List<Object>` and a raw `List`?**
`List<Object>` holds anything, but a `List<String>` can't be assigned to it (invariance). `List<?>` accepts a list
of any type, but you can only add `null`, because the element type is unknown. A raw `List` accepts and adds
anything with only a warning: the type checks are off. Prefer `List<?>` for "a list of something".

**Q: Why doesn't `l.set(i, l.get(j))` compile for a `List<?> l`, and how do you fix it?**
Each use of `?` is a separate unknown type; javac reports "Object cannot be converted to CAP#1". Delegate to a
private generic helper, `<T> void swapHelper(List<T> l, int i, int j)`, which captures the wildcard as `T`. That
keeps the simple `List<?>` signature in the public API. `Collections.swap` has that signature too, but inside it uses
a raw `List`; its source comment notes that capturing the wildcard would need exactly this private helper.

## Practise it

**Practice:** Write `static <T> void moveAll(... from, ... to)`, which moves every element from one collection to
another. Choose the wildcards so that moving a `List<Integer>` into a `List<Number>` compiles, and explain each
choice using PECS.

## References
- [Generics tutorial: wildcards and erasure](https://docs.oracle.com/javase/tutorial/java/generics/index.html)
- [Java Language Specification: type erasure](https://docs.oracle.com/javase/specs/jls/se21/html/jls-4.html#jls-4.6)
- [`Collections.copy`](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/Collections.html#copy(java.util.List,java.util.List))
