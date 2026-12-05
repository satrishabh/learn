**Baseline:** Java 21. **Prerequisites:** Java basics.

Screening calls often open with core language questions. They sound simple, but each has a precise answer and a
common trap.

## `==` versus `equals`

`==` compares **references** for objects: are these the same object? For primitives it compares values.
`equals` compares **logical equality**, as the class defines it. `Object.equals` falls back to `==`, so a class
gets value equality only if it overrides `equals` (records do this automatically).

**Trap:** comparing boxed numbers with `==`. `Integer.valueOf` caches values from -128 to 127, so `==` on two
`Integer` objects happens to work for small numbers and fails for larger ones. Always use `equals`, or compare
`int` values.

**Trap:** unboxing a `null`. `int total = map.get(key);` throws `NullPointerException` when the key is missing.

## The `equals` and `hashCode` contract

- If `a.equals(b)`, then `a.hashCode() == b.hashCode()`. The reverse is not required: different objects may share
  a hash code.
- `equals` must be reflexive, symmetric, transitive and consistent, and `x.equals(null)` is false.

Hash-based collections find the bucket by `hashCode`, then check candidates with `equals`. If you override
`equals` but not `hashCode`, two equal keys land in different buckets, so `map.get(equalKey)` returns null.
Fields used in `hashCode` should not change while the object is a key (step 5 shows what goes wrong).

## Strings

- `String` is **immutable**. Methods like `toUpperCase` return a new string. Immutability makes strings safe to
  share between threads, safe as map keys, and lets the hash code be cached.
- **String literals are interned**: identical literals, and compile-time constants such as `"ja" + "va"`, refer
  to one object in the string pool. `new String("java")` always creates a new object.
- Building strings in a loop with `+` creates a new string each time. Use `StringBuilder`, which is mutable and
  not synchronized. `StringBuffer` is the old synchronized version, and you rarely need it.

## Java is always pass-by-value

Java passes a **copy of the value** to a method. For an object, that value is the reference. So a method can
change the object the reference points to, but assigning a new object to the parameter does not affect the
caller's variable. Saying "objects are passed by reference" is the classic wrong answer.

## `final`, `static` and overriding

- `final` variable: assigned once. A `final` reference can still point to a mutable object. `final` method: cannot
  be overridden. `final` class: cannot be extended (`String` is final).
- `static` members belong to the class, not an instance. Static methods are **hidden**, not overridden: the call
  is chosen by the compile-time type.
- **Overloading** is the same name with different parameter types, resolved at compile time. **Overriding** is a
  subclass replacing an instance method with the same signature, chosen at run time by the object's actual class.
- `finally` is a block that runs after `try` however it ends, even after a `return`, unless the JVM stops
  first (for example `System.exit`). `finalize` is a cleanup hook deprecated for removal since Java 18 (JEP 421);
  use try-with-resources, or a `java.lang.ref.Cleaner` for long-lived objects. `--finalization=disabled` shows
  whether anything still depends on it.

## Worked example

Save as `EqualityDemo.java`.

```java
public class EqualityDemo {
    record Point(int x, int y) {}

    static void change(StringBuilder text) {
        text.append("!");                   // changes the caller's object
        text = new StringBuilder("other");  // changes only this method's copy of the reference
    }

    public static void main(String[] args) {
        String a = "java";
        String b = "ja" + "va";             // compile-time constant: the same pooled object as a
        String c = new String("java");      // always a new object
        System.out.println((a == b) + " " + (a == c) + " " + a.equals(c));
        System.out.println(c.intern() == a);

        Integer small1 = 127, small2 = 127, big1 = 128, big2 = 128;
        System.out.println((small1 == small2) + " " + (big1 == big2) + " " + big1.equals(big2));

        System.out.println(new Point(1, 2).equals(new Point(1, 2)));

        var text = new StringBuilder("hi");
        change(text);
        System.out.println(text);
    }
}
```

Run `java EqualityDemo.java`. Expected output, with default JVM settings:

```text
true false true
true
true false true
true
hi!
```

The `Integer` line depends on the cache: `127` boxes to one cached object, but `128` creates two objects. The
cache's upper limit can be raised with `-XX:AutoBoxCacheMax`, which is one more reason never to rely on it.

## Interview questions

**Q: What do `"a" + 1 + 2` and `1 + 2 + "a"` evaluate to?**
`"a12"` and `"3a"`. `+` is evaluated left to right: once one operand is a `String`, each later `+` is string
concatenation; before that, it is integer addition.

**Q: What is `Integer.MAX_VALUE + 1`, and how do you catch overflow?**
`-2147483648`: `int` arithmetic wraps silently. `Math.addExact`, `multiplyExact` and `toIntExact` throw
`ArithmeticException` ("integer overflow") instead. A related trap: `Math.abs(Integer.MIN_VALUE)` is still
`-2147483648`, because the positive value doesn't fit in an `int`.

**Q: Why is `0.1 + 0.2` not `0.3`, and how do you handle money?**
`double` is binary floating point, and 0.1 has no exact binary form, so the sum prints `0.30000000000000004`. Use
`BigDecimal` built from a string (`new BigDecimal("0.1")`); `new BigDecimal(0.1)` captures the binary error
exactly: `0.1000000000000000055511151231257827021181583404541015625`. Compare amounts with `compareTo`:
`new BigDecimal("2.0").equals(new BigDecimal("2.00"))` is false because `equals` also compares the scale.

**Q: Why does `Integer x = flag ? map.get(key) : 0;` throw `NullPointerException` when the key is missing?**
One operand is an `int`, so the conditional expression has type `int`: `map.get(key)` is unboxed before the result
is boxed again, and unboxing `null` throws. Make both operands `Integer` (`Integer.valueOf(0)`), or use
`map.getOrDefault(key, 0)`.

**Q: With overloads `f(Object)` and `f(String)`, what does `f(null)` call? And with `f(String)` and `f(Integer)`?**
`f(String)`: overload resolution picks the most specific applicable method, and `String` is more specific than
`Object`. With `f(String)` and `f(Integer)` neither is more specific, so the call doesn't compile ("reference to f is
ambiguous"); cast the argument, as in `f((String) null)`.

**Q: What do `Math.round(2.5)` and `Math.round(-2.5)` return?**
`3` and `-2`. `Math.round` rounds half up, towards positive infinity, not away from zero. For other rules, such as
banker's rounding, use `BigDecimal.setScale(0, RoundingMode.HALF_EVEN)`.

## Practise it

**Practice:** Explain each line of the output aloud. Then write a `Money` class with `amount` and `currency`,
override only `equals`, put one in a `HashSet`, and show that `contains` fails for an equal object. Fix it by
adding `hashCode`, or by making `Money` a record.

## References
- [`Object.equals` and `hashCode` contract](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/Object.html)
- [`Integer.valueOf` caching](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/Integer.html#valueOf(int))
- [Java Language Specification: method invocation and evaluation](https://docs.oracle.com/javase/specs/jls/se21/html/jls-15.html#jls-15.12)
