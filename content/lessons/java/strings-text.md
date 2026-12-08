**Baseline:** Java 25; everything here behaves the same on Java 21. **Prerequisites:** "Control flow and methods:
switch expressions, overloading, varargs and recursion": you can write loops and methods and run a class.

## What you will learn

- Why a `String` never changes, and what `==` and `equals` really compare. String literals and the intern pool,
  explained with a diagram.
- The everyday String API, including the methods added in Java 11 to 15: `isBlank`, `strip`, `lines`, `repeat`,
  `formatted`.
- When to use `StringBuilder`, and why `+=` in a loop is slow.
- Text blocks, standard since Java 15 (JEP 378): how indentation is removed, and the `\s` and line-continuation
  escapes.
- Formatting with `String.format` and `formatted`, and why the locale matters.
- Unicode: `char` is a UTF-16 code unit, not a character. Surrogate pairs, byte counts, `toLowerCase` in Turkish, and
  `split` taking a regular expression.

Where this shows up: building messages, CSV lines, log lines, URLs, slugs and reports. Many bugs here pass the tests
on a developer laptop and break for a user with another locale, or with an emoji in their name. Interviewers ask
"why is String immutable?", "== or equals?", "String, StringBuilder or StringBuffer?" and "what does
`split(".")` return?".

## Immutable strings, `==` and the pool

The `String` javadoc says it plainly: strings are constant, and their values cannot be changed after they are
created. Every "changing" method (`toUpperCase`, `replace`, `strip`, `substring`) returns a **new** `String`.
Calling `title.toUpperCase();` without using the result does nothing. Line 1 of the worked example shows this.

Because strings never change, they are safe to share between threads, safe as `HashMap` keys, and safe to reuse.
Java reuses them:

- A string literal always refers to the same `String` instance (JLS 3.10.5). Constant expressions such as
  `"ja" + "va"` are interned too, as if by calling `String.intern()`.
- Strings built by concatenation **at run time** are new, distinct objects (JLS 15.18.1). So is
  `new String("java")`.

```mermaid
flowchart LR
    accTitle: Which strings share an object
    accDescr: Variables a and b both hold the literal "java", so they point at the same interned String. The constant expression "ja" + "va" also points there. new String("java") and the run-time concatenation part + "va" each create a separate String object with the same characters.
    subgraph pool["interned strings"]
        J["String: java"]
    end
    A["a = #quot;java#quot;"] --> J
    B["b = #quot;java#quot;"] --> J
    K["#quot;ja#quot; + #quot;va#quot; (constant)"] --> J
    C["c = new String(#quot;java#quot;)"] --> C1["String: java (new object)"]
    R["joined = part + #quot;va#quot; (run time)"] --> R1["String: java (new object)"]
```

`==` compares **references**: is this the same object? `equals` compares the characters. Line 2 shows `a == c`
and `a == joined` are `false` even though the text matches. Code that compares strings with `==` can pass tests that
use literals and then fail on input read from a file or a request. Always use `equals`, or `Objects.equals` when
either side can be `null`. `intern()` exists, but you rarely need it.

How the text is stored is an implementation detail. Since JDK 9, compact strings (JEP 254) store text that fits in
Latin-1 as one byte per character, instead of two. The public API is unchanged.

## The String API you use every day

| Need | Method | Since |
|---|---|---|
| Is there any text at all? | `isEmpty()`; `isBlank()` treats white space as empty | `isBlank`: 11 |
| Remove white space at the ends | `strip()`, `stripLeading()`, `stripTrailing()` | 11 |
| Split into lines | `lines()`, a `Stream<String>` | 11 |
| Repeat | `repeat(n)` | 11 |
| Fill in a template | `"...".formatted(args)`, like `String.format` | 15 |
| Join | `String.join(", ", parts)` | 1.8 |
| Search | `contains`, `indexOf`, `startsWith`, `endsWith` | |
| Compare | `equals`, `equalsIgnoreCase`, `compareTo` | |

`trim()` is older and removes only characters up to U+0020. `strip()` removes every character that
`Character.isWhitespace(int)` accepts. Line 9 shows an em space (U+2003) that `trim()` keeps and `strip()` removes.

`split` takes a **regular expression**. In a regex, `.` matches any character, so `"a.b.c".split(".")` finds only
empty strings, and returns no parts. Use `split("\\.")` or `split(Pattern.quote("."))`. `split` also drops trailing
empty strings unless you pass a negative limit, which matters for CSV lines that end with empty columns (line 8).

## StringBuilder

Each `+=` on a `String` builds a new string and copies everything so far. In a loop that is O(n²) character copies.
`StringBuilder` appends into one growable buffer. On our machine, 50,000 appends of `"x"` took 339 ms with `+=` and
2 ms with `StringBuilder`. Your timings will differ; the gap is what matters.

- A single expression like `"Hi " + name + "!"` is fine. The compiler handles it.
- Use `StringBuilder` when you build text across loop iterations or methods.
- `StringBuffer` is the older, synchronized version. The `StringBuilder` javadoc recommends `StringBuilder` when only
  one thread uses the buffer, which is almost always.

## Text blocks (since Java 15, JEP 378)

Text blocks were previewed in Java 13 (JEP 355) and 14 (JEP 368), and are standard since Java 15. A text block
starts with `"""` followed by a **line break**, so `"""Hello"""` is a compile error:

```text
OneLine.java:2: error: illegal text block open delimiter sequence, missing line terminator
    String s = """Hello""";
                  ^
```

The compiler processes the content in three steps (JLS 3.10.6):

1. Line breaks become `\n` (LF), whatever the source file uses.
2. Incidental indentation is removed, as if by `String.stripIndent()`. The least-indented line, or the closing `"""`,
   sets the left margin. Trailing spaces on each line are removed too.
3. Escapes are translated, as if by `String.translateEscapes()`.

Two escapes are useful in text blocks (JLS 3.10.7):

- `\s` is a single space, and it is not removed as trailing white space.
- `\` at the end of a line joins it to the next line.

In the worked example's certificate, the lines indented two spaces more than the margin keep those two spaces, and
`Signed:\s` keeps its trailing space. `formatted` fills in the `%s` and `%d`.

## Formatting and the locale

`String.format(pattern, args)` and `pattern.formatted(args)` use `java.util.Formatter` syntax:

| Pattern | Meaning |
|---|---|
| `%s` | a value's `toString` |
| `%d`, `%5d` | an integer, right-aligned in 5 columns |
| `%-10s` | left-aligned in 10 columns |
| `%.2f` | two decimal places, rounded |
| `%,d` | grouping separators |
| `%%` | a literal percent sign |

Without a `Locale` argument, `String.format` uses the default locale for formatting. Line 5 shows the same `%,d`
giving `1,234,567` with `Locale.ROOT` and `1.234.567` with `Locale.GERMANY`. Pass a locale when the output goes to
a machine (CSV, JSON, logs), and the user's locale when a person reads it.

## Unicode: `char` is not a character

A `String` is a sequence of UTF-16 code units, and `length()` returns the number of code units. Characters outside
the Basic Multilingual Plane, such as most emoji, take **two** `char`s, called a surrogate pair. Line 6 shows a review
of six code points that has a `length()` of 7 and takes 10 bytes in UTF-8.

- `substring` and `charAt` work on code units, so they can cut a pair in half (line 6). Use `codePoints()`,
  `codePointCount` and `offsetByCodePoints` when user text is involved.
- `StringBuilder.reverse()` treats a surrogate pair as one character. A loop that reverses `char`s does not.
- Convert to bytes with an explicit charset: `getBytes(StandardCharsets.UTF_8)`. Since JDK 18 the default charset is
  UTF-8 (JEP 400), but naming it makes the code clear on any JDK.
- `toLowerCase()` and `toUpperCase()` without arguments use the default locale. In Turkish, `"TITLE".toLowerCase()`
  gives a dotless `ı` (U+0131), as the `String` javadoc warns (line 7). For identifiers, keys and protocol text,
  use `toLowerCase(Locale.ROOT)`.

## Common mistakes

- Comparing strings with `==`.
- Calling `replace` or `toUpperCase` and ignoring the result.
- `+=` in a loop over large input.
- `split(".")` or `split("|")` without escaping, and losing trailing empty columns.
- `toLowerCase()` with no locale on keys, emails or file names.
- Counting characters with `length()` for user-visible limits, such as a 20-character display name.
- Formatting numbers for a file or API with the default locale.

## Worked example

`TextLab.java` shows each point, and prints code points as `U+XXXX` so the output reads the same on every console.

```java
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.Locale;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

public class TextLab {
    // Show each code point as U+XXXX, so the output is plain ASCII on every console.
    static String codes(String s) {
        return s.codePoints().mapToObj(cp -> "U+%04X".formatted(cp)).collect(Collectors.joining(" "));
    }

    // A progress bar built with repeat (since Java 11) and a StringBuilder.
    static String progressBar(int done, int total, int width) {
        int filled = done * width / total;
        return new StringBuilder("[")
                .append("#".repeat(filled))
                .append("-".repeat(width - filled))
                .append("] ")
                .append(done * 100 / total)
                .append('%')
                .toString();
    }

    public static void main(String[] args) {
        // 1. Strings are immutable: methods return a new String.
        String title = "streams";
        title.toUpperCase();
        String upper = title.toUpperCase();
        System.out.println("1 title after toUpperCase(): " + title + "; assigned result: " + upper);

        // 2. == compares references; equals compares characters.
        String a = "java";
        String b = "java";
        String c = new String("java");
        String part = "ja";
        String joined = part + "va";
        System.out.println("2 a == b: " + (a == b) + ", a == c: " + (a == c) + ", a == joined: " + (a == joined)
                + ", a == (\"ja\" + \"va\"): " + (a == ("ja" + "va")) + ", a == joined.intern(): " + (a == joined.intern())
                + ", a.equals(c): " + a.equals(c));

        // 3. StringBuilder for text built in steps.
        System.out.println("3 " + progressBar(3, 8, 16) + " | " + progressBar(8, 8, 16));

        // 4. A text block: incidental indentation is removed, \s keeps a trailing space, \ joins lines.
        String certificate = """
            Certificate of completion
              Learner: %s
              Course:  %s \
            (%d lessons)
            Signed:\s
            """.formatted("Asha", "Java foundations", 12);
        certificate.lines().forEach(line -> System.out.println("4 |" + line + "|"));

        // 5. Formatting: width, alignment, precision, and grouping that depends on the locale.
        System.out.println("5 " + String.format(Locale.ROOT, "%-10s|%5d|%7.2f%%", "streams", 42, 87.456)
                + "  ROOT %,d: " + String.format(Locale.ROOT, "%,d", 1234567)
                + "  GERMANY %,d: " + String.format(Locale.GERMANY, "%,d", 1234567));

        // 6. Unicode: length() counts UTF-16 code units, not characters as people see them.
        String review = "Caf\u00E9 \uD83D\uDC4D";
        System.out.println("6 code points: " + codes(review) + "; length(): " + review.length()
                + ", codePointCount: " + review.codePointCount(0, review.length())
                + ", UTF-8 bytes: " + review.getBytes(StandardCharsets.UTF_8).length);
        String cut = review.substring(0, 6);
        System.out.println("  substring(0, 6) ends with a lone surrogate: " + Character.isSurrogate(cut.charAt(5))
                + "; StringBuilder.reverse keeps the pair: " + codes(new StringBuilder(review).reverse().toString()));

        // 7. Case conversion depends on the locale unless you pass one.
        String tr = "TITLE".toLowerCase(Locale.forLanguageTag("tr"));
        System.out.println("7 Turkish lower case: " + codes(tr) + ", equals \"title\": " + tr.equals("title")
                + "; Locale.ROOT: " + "TITLE".toLowerCase(Locale.ROOT));

        // 8. split takes a regular expression, and drops trailing empty strings unless the limit is negative.
        System.out.println("8 \"a.b.c\".split(\".\"): " + "a.b.c".split(".").length + " parts, split(Pattern.quote(\".\")): "
                + Arrays.toString("a.b.c".split(Pattern.quote("."))) +"; \"x,y,,\".split(\",\"): " + Arrays.toString("x,y,,".split(","))
                + ", with limit -1: " + Arrays.toString("x,y,,".split(",", -1)));

        // 9. trim removes characters <= U+0020; strip (since 11) removes all Unicode white space.
        String padded = "\u2003java\u2003";
        System.out.println("9 trim(): " + codes(padded.trim()) + "; strip(): " + codes(padded.strip())
                + "; space-tab-space isBlank(): " + " \t ".isBlank());
    }
}
```

Output on JDK 25 (the same on JDK 21):

```text
1 title after toUpperCase(): streams; assigned result: STREAMS
2 a == b: true, a == c: false, a == joined: false, a == ("ja" + "va"): true, a == joined.intern(): true, a.equals(c): true
3 [######----------] 37% | [################] 100%
4 |Certificate of completion|
4 |  Learner: Asha|
4 |  Course:  Java foundations (12 lessons)|
4 |Signed: |
5 streams   |   42|  87.46%  ROOT %,d: 1,234,567  GERMANY %,d: 1.234.567
6 code points: U+0043 U+0061 U+0066 U+00E9 U+0020 U+1F44D; length(): 7, codePointCount: 6, UTF-8 bytes: 10
  substring(0, 6) ends with a lone surrogate: true; StringBuilder.reverse keeps the pair: U+1F44D U+0020 U+00E9 U+0066 U+0061 U+0043
7 Turkish lower case: U+0074 U+0131 U+0074 U+006C U+0065, equals "title": false; Locale.ROOT: title
8 "a.b.c".split("."): 0 parts, split(Pattern.quote(".")): [a, b, c]; "x,y,,".split(","): [x, y], with limit -1: [x, y, , ]
9 trim(): U+2003 U+006A U+0061 U+0076 U+0061 U+2003; strip(): U+006A U+0061 U+0076 U+0061; space-tab-space isBlank(): true
```

What to notice:

- **Line 2:** only the literal and the constant expression share the object. `intern()` returns the shared one.
- **Line 4:** the margin is 12 spaces, set by the least-indented lines and the closing `"""`. The `\` joined the course line with the next one, and `\s`
  kept the space after `Signed:`.
- **Line 6:** `length()` is 7 for six code points. `substring(0, 6)` ends with half of the emoji.
- **Line 7:** the second code point is U+0131, not `i`, so `equals("title")` is `false`.

## Practice and self-review

1. Change `progressBar` to round to the nearest percent instead of rounding down.
2. Rewrite the certificate without a text block. Which version is easier to read and to change?
3. Write `truncate(String s, int maxCodePoints)` so it never cuts an emoji in half.
4. The Practice room exercise for this lesson asks you to build URL slugs from lesson titles, safely in any locale.

Self-review: can you explain why `a == joined` is `false` but `a == ("ja" + "va")` is `true`?

## References

- [String (JDK 25 API): immutability, intern, length, split, strip, trim, toLowerCase and the Turkish example, format](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/lang/String.html)
- [StringBuilder (JDK 25 API): no synchronization, reverse and surrogate pairs](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/lang/StringBuilder.html)
- [Formatter (JDK 25 API): format syntax](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/Formatter.html)
- [Character (JDK 25 API): isWhitespace, isSurrogate, Unicode representation](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/lang/Character.html)
- [Charset (JDK 25 API): the default charset is UTF-8](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/nio/charset/Charset.html)
- [JLS 25, chapter 3: 3.10.5 String Literals, 3.10.6 Text Blocks, 3.10.7 Escape Sequences](https://docs.oracle.com/javase/specs/jls/se25/html/jls-3.html)
- [JLS 25, 15.18.1: String Concatenation Operator +](https://docs.oracle.com/javase/specs/jls/se25/html/jls-15.html#jls-15.18.1)
- [Java Language Changes by release (JDK 25 docs): text blocks standard in 15 (JEP 378; previews JEP 355 and 368)](https://docs.oracle.com/en/java/javase/25/language/java-language-changes-release.html)
- [Programmer's Guide to Text Blocks (JDK 25)](https://docs.oracle.com/en/java/javase/25/text-blocks/index.html)
- [JDK 9 What's New: JEP 254 Compact Strings](https://docs.oracle.com/javase/9/whatsnew/toc.htm)
- [JDK 18 release notes: JEP 400 UTF-8 by Default](https://www.oracle.com/java/technologies/javase/18-relnote-issues.html)
