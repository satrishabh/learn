**Baseline:** Java 25, JUnit 6.1.3 (the current release, checked on 2026-12-09) and Maven Surefire 3.6.1. JUnit 6
requires Java 17 or later at runtime. **Prerequisites:** "Build tools: Maven and Gradle side by side, dependencies, scopes and the wrapper" and "Exceptions: checked and
unchecked, try-with-resources, chaining and what not to catch".

## What you will learn

- How JUnit is put together (Platform, Jupiter, Vintage) and how to add it to a Maven build with the JUnit BOM.
- The shape of a good test: arrange, act, assert, one behaviour per test, names that say what broke.
- The lifecycle: a new test instance per test method, `@BeforeEach`, `@AfterEach`, `@BeforeAll`, `@AfterAll`.
- Assertions: `assertEquals`, `assertThrows`, `assertAll`, and messages.
- Parameterised tests (`@ParameterizedTest` with `@CsvSource`, `@ValueSource`, `@NullAndEmptySource`,
  `@MethodSource`) and `@Nested` test classes.
- Reading a test failure in Maven's output.

Where this shows up: every Java project has a `src/test/java` folder, and pull requests are reviewed with their tests.
Interviews ask "what is the difference between `@BeforeEach` and `@BeforeAll`?", "how do you test that a method
throws?" and "what is a parameterised test?". Test doubles with Mockito are the next lesson.

## What JUnit is

The JUnit user guide describes JUnit 6.1.3 as "JUnit Platform + JUnit Jupiter + JUnit Vintage":

- **JUnit Platform** launches test engines; IDEs and build tools such as Maven and Gradle talk to it.
- **JUnit Jupiter** is the programming model you write tests with (`@Test`, `Assertions`) and its test engine.
- **JUnit Vintage** runs old JUnit 3 and 4 tests. The guide says it "is deprecated and should only be used
  temporarily while migrating".

For Maven, the guide recommends importing the **JUnit BOM** (`org.junit:junit-bom`) so that every JUnit artifact gets
the same version, and then depending on `junit-jupiter` with `test` scope. As of JUnit 6.0 the minimum Maven
Surefire version is 3.0.0; the worked example pins 3.6.1. `mvn test` runs every test class under `src/test/java`.

## The shape of a test

```java
@Test
void totalAddsPrices() {
    // arrange
    cart.add("Streams", 49_900);
    cart.add("Records", 29_900);
    // act
    long total = cart.total();
    // assert
    assertEquals(79_800, total);
}
```

- **Arrange, act, assert.** Set up the state, do one thing, check the result. If a test needs several "act" steps,
  it is probably several tests.
- **One behaviour per test, named after it.** When `negativePriceIsRejected` fails, the name tells you what broke
  before you read the code. `@DisplayName("an empty cart costs nothing")` gives a readable name to reports.
- **Package-private is enough.** The guide: test classes, test methods and lifecycle methods "are not required to be
  public, but they must not be private", and it recommends omitting `public`.
- **Tests must not depend on each other** or on the order they run in.

## The lifecycle

JUnit "creates a new instance of each test class before executing each test method", so a field set in one test is
never seen by another. That default is called the per-method lifecycle.

| Annotation | Runs | Notes |
|---|---|---|
| `@BeforeEach` | before every test method | the usual place for fresh test data |
| `@AfterEach` | after every test method | clean up files, connections |
| `@BeforeAll` | once, before all tests of the class | must be `static` unless the class uses `@TestInstance(Lifecycle.PER_CLASS)` |
| `@AfterAll` | once, after all tests of the class | same rule |

A `@Nested` class is an inner (non-static) class whose tests run with the outer class's setup first. The guide says
the outer `@BeforeEach` applies "in all levels in the nesting tree below the class in which it is defined":

```mermaid
sequenceDiagram
    accTitle: Lifecycle of a nested test
    accDescr: For each test in the nested DiscountCodes class, JUnit creates a CartTest instance and a DiscountCodes instance, runs the outer BeforeEach newCart, then the inner BeforeEach fillCart, then the test method.
    participant J as JUnit
    participant O as CartTest
    participant N as DiscountCodes
    J->>O: new CartTest()
    J->>N: new DiscountCodes()
    J->>O: @BeforeEach newCart()
    J->>N: @BeforeEach fillCart()
    J->>N: knownCodes("WELCOME10", 108000)
    Note over J,N: and again, with new instances, for every other test
```

## Assertions

`org.junit.jupiter.api.Assertions` has static methods; import the ones you use.

- **`assertEquals(expected, actual)`**: the expected value comes **first**. Swapping them gives a failure message that
  says the opposite of what happened.
- **A message** can be passed as the last argument, as a `String` or a `Supplier<String>`; the supplier "is evaluated
  lazily", only when the assertion fails.
- **`assertThrows(Type.class, () -> ...)`** passes if the code throws that type "or a subtype thereof" and **returns
  the exception**, so you can check its message. `assertThrowsExactly` rejects subtypes.
- **`assertAll(...)`** runs every check it is given and reports all failures together, instead of stopping at the
  first one.

Check what the method promises, not how it does it. `assertEquals(108000, cart.total())` survives a rewrite of
`total()`; a test that inspects a private list doesn't.

## Parameterised tests

When the same check runs on several inputs, one `@ParameterizedTest` replaces several copies of a test. Each row runs
as its own test, with its own report entry. They need the `junit-jupiter-params` artifact, which the
`junit-jupiter` dependency already brings in.

| Source | Gives | In the worked example |
|---|---|---|
| `@ValueSource(strings = {...})` | one argument per value | blank codes `" "` and `"\t"` |
| `@NullAndEmptySource` | `null`, then an empty value | `null` and `""` codes |
| `@CsvSource({...})` | several arguments per row, converted to the parameter types | code and expected total |
| `@MethodSource("name")` | a `Stream<Arguments>` from a factory method | values around the 1,000 rupee threshold |

- In `@CsvSource`, leading and trailing spaces are trimmed "except within a quoted string", so `' STUDENT25 '` keeps
  its spaces.
- A `@MethodSource` factory in the test class must be `static` unless the class uses the per-class lifecycle.
- `@ParameterizedTest(name = "{0} -> {1}")` names each row from its arguments.

**Test the edges.** The `@MethodSource` rows sit just under, on and just over the threshold, where off-by-one bugs
live (`>` instead of `>=`).

## Reading a failure

To see one, break the discount: change `subtotal / 10` to `subtotal / 9` and run `mvn test` again. Maven's summary (real
output, JDK 25):

```text
[ERROR] Failures: 
[ERROR]   CartTest.knownCodes(String, long)[1] expected: <108000> but was: <106667>
[ERROR]   CartTest.knownCodes(String, long)[2] expected: <108000> but was: <106667>
[ERROR] 
[ERROR] Tests run: 14, Failures: 2, Errors: 0, Skipped: 0
```

- `[1]` and `[2]` are the first two `@CsvSource` rows. The third row uses `STUDENT25`, so it still passes.
- Any failure fails the build: the run ends with `BUILD FAILURE`.
- The full stack traces are in `target/surefire-reports`.

## Common mistakes

- `assertEquals(actual, expected)`: the message then reads backwards.
- One giant test that checks ten behaviours, so the first failure hides the other nine.
- Tests that share mutable `static` state, or rely on running in a particular order.
- Catching the exception in a `try`/`catch` in the test instead of using `assertThrows`, and forgetting to fail when
  nothing is thrown.
- `@BeforeAll` on an instance method without `@TestInstance(Lifecycle.PER_CLASS)`.
- Testing private details instead of the public behaviour.
- Leaving out JUnit's BOM and mixing artifact versions by hand.

## Worked example

A cart that applies discount codes, with prices in paise (1 rupee = 100 paise) so there is no `double` rounding.
`CartTest` has 14 tests: 4 plain ones, 3 + 4 rows of two parameterised tests in the nested class, plus 3 rows of a
`@MethodSource` test. Create the files in a `cart` folder.

`pom.xml`:

```xml
<project xmlns="http://maven.apache.org/POM/4.0.0">
  <modelVersion>4.0.0</modelVersion>
  <groupId>com.example</groupId>
  <artifactId>cart</artifactId>
  <version>1.0.0</version>

  <properties>
    <maven.compiler.release>25</maven.compiler.release>
    <project.build.sourceEncoding>UTF-8</project.build.sourceEncoding>
  </properties>

  <dependencyManagement>
    <dependencies>
      <dependency>
        <groupId>org.junit</groupId>
        <artifactId>junit-bom</artifactId>
        <version>6.1.3</version>
        <type>pom</type>
        <scope>import</scope>
      </dependency>
    </dependencies>
  </dependencyManagement>

  <dependencies>
    <dependency>
      <groupId>org.junit.jupiter</groupId>
      <artifactId>junit-jupiter</artifactId>
      <scope>test</scope>
    </dependency>
  </dependencies>

  <build>
    <plugins>
      <plugin>
        <artifactId>maven-surefire-plugin</artifactId>
        <version>3.6.1</version>
      </plugin>
    </plugins>
  </build>
</project>
```

`src/main/java/com/example/Cart.java`:

```java
package com.example;

import java.util.ArrayList;
import java.util.List;

/** A course cart. Prices are in paise (1 rupee = 100 paise), so there is no rounding with double. */
public final class Cart {
    public record Item(String course, long price) {
        public Item {
            if (price < 0) throw new IllegalArgumentException("price must not be negative: " + price);
        }
    }

    private final List<Item> items = new ArrayList<>();
    private String code;

    public void add(String course, long price) {
        items.add(new Item(course, price));
    }

    public int size() {
        return items.size();
    }

    public long subtotal() {
        return items.stream().mapToLong(Item::price).sum();
    }

    /** WELCOME10: 10% off. STUDENT25: 25% off, only on a subtotal of at least 1,000 rupees. */
    public void apply(String code) {
        if (code == null || code.isBlank()) throw new IllegalArgumentException("code is blank");
        String c = code.strip().toUpperCase();
        if (!c.equals("WELCOME10") && !c.equals("STUDENT25")) {
            throw new IllegalArgumentException("unknown code: " + code);
        }
        this.code = c;
    }

    public long total() {
        long subtotal = subtotal();
        if ("WELCOME10".equals(code)) return subtotal - subtotal / 10;
        if ("STUDENT25".equals(code) && subtotal >= 100_000) return subtotal - subtotal / 4;
        return subtotal;
    }
}
```

`src/test/java/com/example/CartTest.java`:

```java
package com.example;

import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import java.util.stream.Stream;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.MethodSource;
import org.junit.jupiter.params.provider.NullAndEmptySource;
import org.junit.jupiter.params.provider.ValueSource;

class CartTest {
    private Cart cart;

    @BeforeEach
    void newCart() {
        cart = new Cart();                    // a fresh cart for every test
    }

    @Test
    @DisplayName("an empty cart costs nothing")
    void emptyCart() {
        assertEquals(0, cart.total());
    }

    @Test
    void totalAddsPrices() {
        // arrange
        cart.add("Streams", 49_900);
        cart.add("Records", 29_900);
        // act
        long total = cart.total();
        // assert
        assertEquals(79_800, total);
    }

    @Test
    void negativePriceIsRejected() {
        IllegalArgumentException e = assertThrows(IllegalArgumentException.class, () -> cart.add("Free?", -1));
        assertEquals("price must not be negative: -1", e.getMessage());
        assertEquals(0, cart.size(), "nothing should be added");
    }

    @Nested
    class DiscountCodes {
        @BeforeEach
        void fillCart() {
            cart.add("Spring Boot", 120_000);     // runs after the outer @BeforeEach
        }

        @ParameterizedTest(name = "{0} -> {1}")
        @CsvSource({
            "WELCOME10,   108000",
            "welcome10,   108000",
            "' STUDENT25 ', 90000",
        })
        void knownCodes(String code, long expected) {
            cart.apply(code);
            assertEquals(expected, cart.total());
        }

        @ParameterizedTest
        @NullAndEmptySource
        @ValueSource(strings = {" ", "\t"})
        void blankCodesAreRejected(String code) {
            assertThrows(IllegalArgumentException.class, () -> cart.apply(code));
        }

        @Test
        void unknownCodeKeepsTheOldTotal() {
            var e = assertThrows(IllegalArgumentException.class, () -> cart.apply("FREE100"));
            assertAll(
                () -> assertEquals("unknown code: FREE100", e.getMessage()),
                () -> assertEquals(120_000, cart.total()));
        }
    }

    static Stream<Arguments> studentThreshold() {
        return Stream.of(
            Arguments.of(99_999, 99_999),     // just under 1,000 rupees: no discount
            Arguments.of(100_000, 75_000),    // exactly 1,000 rupees: 25% off
            Arguments.of(100_001, 75_001));   // 100_001 / 4 = 25_000 (integer division)
    }

    @ParameterizedTest
    @MethodSource("studentThreshold")
    void studentCodeNeedsAThousandRupees(long subtotal, long expected) {
        cart.add("Bundle", subtotal);
        cart.apply("STUDENT25");
        assertEquals(expected, cart.total());
    }
}
```

From the `cart` folder, run `mvn test`. The first run downloads JUnit and the Surefire plugin. The lines near the end
(JDK 25):

```text
[INFO] Tests run: 14, Failures: 0, Errors: 0, Skipped: 0
[INFO] 
[INFO] BUILD SUCCESS
```

What to notice:

- `@BeforeEach newCart()` gives every test, nested ones included, a new cart.
- `negativePriceIsRejected` checks the exception's message and that the cart is still empty.
- `unknownCodeKeepsTheOldTotal` uses `assertAll`, so both checks are reported even if the first fails.
- `studentCodeNeedsAThousandRupees` tests the threshold from both sides.

## Practice and self-review

1. Change `subtotal >= 100_000` to `subtotal > 100_000` in `Cart`. Which test fails, and with what message?
2. Add a `@Test` for applying a second code after the first. Which code should win? Write the test first, then decide.
3. Replace `@NullAndEmptySource` with `@NullSource` only. How many tests run now?
4. The Practice room exercise for this lesson asks you to write the tests for a username policy, including its edge
   cases.

Self-review: can you explain why JUnit creates a new instance of the test class for each test method?

## References

- [JUnit User Guide 6.1.3: overview (Platform, Jupiter, Vintage; Java 17 or higher)](https://docs.junit.org/6.1.3/overview.html)
- [JUnit User Guide: build support (BOM, junit-jupiter, Surefire 3.0.0 minimum since JUnit 6.0)](https://docs.junit.org/6.1.3/running-tests/build-support.html)
- [JUnit User Guide: test classes and methods (visibility)](https://docs.junit.org/6.1.3/writing-tests/test-classes-and-methods.html)
- [JUnit User Guide: annotations (@BeforeAll and @AfterAll must be static unless per-class)](https://docs.junit.org/6.1.3/writing-tests/annotations.html)
- [JUnit User Guide: test instance lifecycle](https://docs.junit.org/6.1.3/writing-tests/test-instance-lifecycle.html)
- [JUnit User Guide: assertions (messages, lazy Supplier messages, grouped assertions)](https://docs.junit.org/6.1.3/writing-tests/assertions.html)
- [JUnit 6.1.3 API: Assertions (assertEquals(expected, actual), assertThrows returns the exception)](https://docs.junit.org/6.1.3/api/org.junit.jupiter.api/org/junit/jupiter/api/Assertions.html)
- [JUnit User Guide: nested tests](https://docs.junit.org/6.1.3/writing-tests/nested-tests.html)
- [JUnit User Guide: parameterized classes and tests (sources, CSV whitespace, static factory methods, display names)](https://docs.junit.org/6.1.3/writing-tests/parameterized-classes-and-tests.html)
- [JUnit releases on GitHub (6.1.3 is the latest release; 6.2.0-M1 is a milestone)](https://github.com/junit-team/junit-framework/releases)
- [Maven Surefire Plugin (3.6.1)](https://maven.apache.org/surefire/maven-surefire-plugin/)
