**Baseline:** Java 25; everything here behaves the same on Java 21. **Prerequisites:** "JDK setup and basics": you
can write and run a small program.

## What you will learn

- The eight primitive types, their ranges, and when to use `int`, `long`, `double` or `BigDecimal`.
- Wrapper classes, autoboxing and the two traps it brings: `==` on boxed values and unboxing `null`.
- Local variable type inference with `var` (since Java 10, JEP 286), and what it does not allow.
- How integer arithmetic overflows silently, how integer division rounds, and how floating point rounds.
- Widening and narrowing conversions, casts, and the hidden cast in `+=`.

Where this shows up: every bug report that says "the total went negative", "the price is off by a paisa" or "the
percentage is always 0" is one of the rules in this lesson. Overflow, `==` on `Integer` and `0.1 + 0.2` are also common
screening questions.

## Primitive types

Java has eight primitive types. Their sizes are fixed by the language, not by the machine (JLS 4.2):

| Type | Size | Range or values | Use it for |
|---|---|---|---|
| `byte` | 8 bits | -128 to 127 | raw bytes from files and networks |
| `short` | 16 bits | -32,768 to 32,767 | rarely; large arrays where memory matters |
| `int` | 32 bits | -2,147,483,648 to 2,147,483,647 | counts, indexes, most whole numbers |
| `long` | 64 bits | about ±9.2 × 10¹⁸ | timestamps, ids, sums that can exceed 2 billion |
| `float` | 32 bits | IEEE 754 binary32 | rarely; graphics, large arrays of approximations |
| `double` | 64 bits | IEEE 754 binary64 | measurements, averages, science |
| `char` | 16 bits | `'\u0000'` to `'￿'` (0 to 65,535) | one UTF-16 code unit |
| `boolean` | n/a | `true`, `false` | conditions |

Literals have a type too. `42` is an `int`, `42L` a `long`, `4.2` a `double` and `4.2f` a `float`. Underscores make
long literals readable: `1_000_000`. A whole-number literal that does not fit in an `int` is a compile error unless it
has the `L` suffix: `int big = 3_000_000_000;` fails with "integer number too large".

A local variable must be given a value before it is read. `int count; System.out.println(count);` fails with
"variable count might not have been initialized". `final` stops a variable from being assigned again.

## Wrapper classes and autoboxing

Each primitive has a wrapper class: `Integer`, `Long`, `Double`, `Character`, `Boolean` and so on. Collections hold
objects, so `List<Integer>` stores `Integer` objects, and Java converts between `int` and `Integer` for you
(**boxing** and **unboxing**, JLS 5.1.7 and 5.1.8). Two traps follow:

- **`==` on wrappers compares objects, not values.** Java guarantees that boxing the same value from -128 to 127
  gives the same object, so `==` happens to work there. For larger values, two boxes of 1000 can be different
  objects, and `==` is `false` (it printed `false` on JDK 25 in the worked example). Compare with `equals`, or
  unbox to `int` first.
- **Unboxing `null` throws `NullPointerException`.** `Integer missing = null; int n = missing;` compiles and fails at
  run time. A `Map<String, Integer>.get` for an absent key returns `null`, which is where this usually comes from.

## `var`: local variable type inference

Since Java 10 (JEP 286), `var` declares a local variable whose type the compiler infers from its initializer. Since
Java 11 (JEP 323), `var` can also declare the parameters of a lambda expression.

```java
var lessons = new ArrayList<String>();   // ArrayList<String>
var streak = 6;                          // int
```

The type is still fixed at compile time: `streak = "six";` does not compile. `var` is not a keyword everywhere,
only where a local variable or lambda parameter type is expected (JLS 3.9). The JLS (14.4) rules it out where there
is nothing to infer from, and javac says so:

| Code | javac 25 says |
|---|---|
| `var noValue;` | cannot infer type for local variable noValue |
| `var nothing = null;` | cannot infer type for local variable nothing |
| `var a = 1, z = 2;` | 'var' is not allowed in a compound declaration |

Use `var` when the type is obvious from the right-hand side (`new`, a literal, a well-named factory). Spell the type
out when it helps a reader, for example for the result of a method whose name does not show it. Fields, method
parameters and return types cannot use `var`.

## Arithmetic: overflow, division and floating point

**Integer overflow is silent.** "The integer operators do not indicate overflow or underflow in any way" (JLS 4.2.2).
`Integer.MAX_VALUE + 1` is `Integer.MIN_VALUE`. To fail loudly instead, use `Math.addExact`, `subtractExact` or
`multiplyExact` (since Java 8), which throw `ArithmeticException`. To get the right answer, widen *before* the
operation: `(long) learners * secondsEach`, not `(long) (learners * secondsEach)`.

**Integer division rounds toward zero** (JLS 15.17.2): `7 / 2` is `3` and `-7 / 2` is `-3`. The remainder takes the
sign of the left operand: `-7 % 2` is `-1`. Dividing an integer by zero throws `ArithmeticException`, but floating
point has values for that: `1.0 / 0` is `Infinity` and `0.0 / 0` is `NaN`.

**Floating point is binary.** `double` follows IEEE 754, so most decimal fractions are approximations: `0.1 + 0.2`
prints `0.30000000000000004`. That is fine for measurements and averages, and wrong for money. Use `BigDecimal`
built from a `String` (`new BigDecimal("1.10")`): the `BigDecimal(double)` constructor copies the binary
approximation, which its documentation calls "somewhat unpredictable". Round explicitly with
`setScale(2, RoundingMode.HALF_UP)`.

**Small types are promoted.** In arithmetic, `byte`, `short` and `char` operands are converted to `int` first (JLS
5.6). So `'a' + 1` is the `int` 98, and `byte b = 10; b = b + 1;` fails with "possible lossy conversion from int to
byte".

## Conversions and casts

Converting to a type that holds every value of the old one is **widening**, and it happens automatically. Going the
other way is **narrowing**, and needs a cast.

```mermaid
flowchart LR
    accTitle: Widening primitive conversions in Java
    accDescr: byte widens to short; short and char widen to int; int widens to long; long widens to float; float widens to double. These happen automatically. Dashed arrows mark int to float and long to double, which may lose precision; long to float, on the main line, may too.
    byte --> short --> int --> long --> float --> double
    char --> int
    int -. "may lose precision" .-> float
    long -. "may lose precision" .-> double
```

Each arrow can be followed further: an `int` also widens to `double` without a cast. Three widenings can still
round (JLS 5.1.2): `int` or `long` to `float`, and `long` to `double`. `(float) 16_777_217` is `1.6777216E7`, one less
than the `int` you started with.

Narrowing casts never fail at run time; they change the value instead (JLS 5.1.3):

- `(int) 3.99` is `3` and `(int) -3.99` is `-3`: the fraction is dropped. Use `Math.round` to round.
- `(int) 1e10` is `2147483647`: a too-large `double` becomes the largest `int`. `(int) Double.NaN` is `0`.
- `(byte) 200` is `-56`: narrowing an integer keeps only the lowest bits.

**Compound assignment hides a cast.** `b += 300` compiles where `b = b + 300` does not, because `E1 op= E2` means
`E1 = (T) ((E1) op (E2))` (JLS 15.26.2). With `byte b = 10`, `b += 300` leaves `b` as `54`.

**Increment operators.** `i++` gives the old value and then adds one; `++i` adds one and then gives the new value.
Keep them on their own line, where the difference cannot surprise a reader.

## Common mistakes

- `done / total * 100` with `int` values: integer division runs first and the result is 0 for any partial progress.
- Multiplying two `int` values whose product can pass 2.1 billion, then storing the result in a `long`. The overflow
  has already happened.
- `double` for money, or `new BigDecimal(0.1)` instead of `new BigDecimal("0.1")`.
- `==` on `Integer`, `Long` or other wrappers.
- Unboxing a `null` from a map lookup.
- Casting to `int` to round.

## Worked example

`ProgressMath.java` works through the numbers a learning platform computes every day: a percentage, a large total, a
price, a cast, learner ids and a streak.

```java
import java.math.BigDecimal;
import java.math.RoundingMode;

public class ProgressMath {
    public static void main(String[] args) {
        // 1. Percent complete: the order of operations decides whether integer division throws the fraction away.
        int done = 7, total = 12;
        System.out.println("1 done/total*100 = " + (done / total * 100)
                + ", done*100/total = " + (done * 100 / total)
                + ", 100.0*done/total = " + (100.0 * done / total));

        // 2. Seconds watched by 50,000 learners, 13 hours each: too big for an int.
        int learners = 50_000, secondsEach = 13 * 60 * 60;
        int wrong = learners * secondsEach;                 // int * int overflows silently
        long right = (long) learners * secondsEach;          // widen one operand first
        System.out.println("2 int: " + wrong + ", long: " + right);
        try {
            Math.multiplyExact(learners, secondsEach);
        } catch (ArithmeticException e) {
            System.out.println("  multiplyExact: " + e.getMessage());
        }

        // 3. Money: three add-ons at 1.10 each.
        double asDouble = 1.10 * 3;
        BigDecimal asDecimal = new BigDecimal("1.10").multiply(BigDecimal.valueOf(3));
        BigDecimal discounted = asDecimal.multiply(new BigDecimal("0.85")).setScale(2, RoundingMode.HALF_UP);
        System.out.println("3 double: " + asDouble + ", BigDecimal: " + asDecimal + ", after 15% off: " + discounted
                + " (double: " + asDouble * 0.85 + ")");

        // 4. Casting: double to int drops the fraction; int to byte keeps only the low 8 bits.
        double average = 87.6;
        System.out.println("4 (int) 87.6 = " + (int) average + ", Math.round(87.6) = " + Math.round(average)
                + ", (byte) 300 = " + (byte) 300);

        // 5. Boxed learner ids: == compares objects, equals compares values.
        Integer idA = 1000, idB = 1000;
        Integer smallA = 42, smallB = 42;
        System.out.println("5 1000 == 1000: " + (idA == idB) + ", 1000 equals 1000: " + idA.equals(idB)
                + ", 42 == 42: " + (smallA == smallB));

        // 6. var infers the type from the initializer; the type is still fixed at compile time.
        var streak = 6;          // int
        var learner = "Asha";    // String
        streak += 1;
        System.out.println("6 " + learner + " streak: " + streak + " days, length of name: " + learner.length());
    }
}
```

Output on JDK 25 (the same on JDK 21):

```text
1 done/total*100 = 0, done*100/total = 58, 100.0*done/total = 58.333333333333336
2 int: -1954967296, long: 2340000000
  multiplyExact: integer overflow
3 double: 3.3000000000000003, BigDecimal: 3.30, after 15% off: 2.81 (double: 2.805)
4 (int) 87.6 = 87, Math.round(87.6) = 88, (byte) 300 = 44
5 1000 == 1000: false, 1000 equals 1000: true, 42 == 42: true
6 Asha streak: 7 days, length of name: 4
```

What to notice:

- Line 1: only the third form keeps the fraction; the second is fine if you want a whole-number percentage.
- Line 2: 2,340,000,000 does not fit in an `int`, so the product wraps to a negative number with no error.
  `multiplyExact` turns the same bug into an exception.
- Line 3: `double` gives `3.3000000000000003`, and after the discount a value that prints as `2.805` but is
  stored in binary, so which way it rounds depends on bits you cannot see. `BigDecimal` gives `3.30` and `2.81` as written.
- Line 4: `(byte) 300` is `44`, because only the lowest 8 bits of 300 survive.
- Line 5: the boxed 42s share one object; the boxed 1000s did not on this JVM. Only `equals` is reliable.

## Practice and self-review

1. Predict `(short) 40_000`, then check it in `jshell`.
2. Rewrite line 2 so it fails loudly instead of wrapping, without changing the variable types.
3. Why does `long total = learners * secondsEach;` still give the wrong answer?
4. The Practice room exercise for this lesson asks you to fix a course-revenue report that goes negative and loses
   paise.

Self-review: for each row of the primitive types table, can you say one situation where you would choose it?

## References

- [JLS 25, 4.2: Primitive Types and Values](https://docs.oracle.com/javase/specs/jls/se25/html/jls-4.html#jls-4.2)
- [JLS 25, 5.1: Kinds of Conversion (widening, narrowing, boxing, unboxing)](https://docs.oracle.com/javase/specs/jls/se25/html/jls-5.html#jls-5.1)
- [JLS 25, 5.6: Numeric Contexts](https://docs.oracle.com/javase/specs/jls/se25/html/jls-5.html#jls-5.6)
- [JLS 25, 14.4: Local Variable Declarations (var)](https://docs.oracle.com/javase/specs/jls/se25/html/jls-14.html#jls-14.4)
- [JLS 25, 3.9: Keywords](https://docs.oracle.com/javase/specs/jls/se25/html/jls-3.html#jls-3.9)
- [JLS 25, 15.17: Multiplicative Operators](https://docs.oracle.com/javase/specs/jls/se25/html/jls-15.html#jls-15.17)
- [JLS 25, 15.26.2: Compound Assignment Operators](https://docs.oracle.com/javase/specs/jls/se25/html/jls-15.html#jls-15.26.2)
- [Java language changes by release: JEP 286 (Java 10) and JEP 323 (Java 11)](https://docs.oracle.com/en/java/javase/25/language/java-language-changes-release.html)
- [Math (JDK 25 API): addExact, multiplyExact, round](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/lang/Math.html)
- [BigDecimal (JDK 25 API)](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/math/BigDecimal.html)
- [Integer (JDK 25 API)](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/lang/Integer.html)
