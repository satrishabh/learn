**Baseline:** Java 25; the code also runs on Java 21. **Prerequisites:** "Java 8: lambdas, streams, default methods,
Optional and java.time, and what else the release changed" in this topic.

## What you will learn

- What Java 9, 10 and 11 added, with the JEP for each change, and how the release model changed after Java 9.
- The features you meet every day: collection factory methods, `var`, the new `String`, `Stream`, `Optional` and
  `Files` methods, and the standard `HttpClient`.
- What the module system changed for ordinary applications, and what Java 11 removed (the Java EE and CORBA modules).
- The small Java 9 language changes: private interface methods, effectively final resources and diamond with anonymous
  classes.

At work, Java 11 is the release many codebases moved to from 8, so a migration from 8 often means meeting these changes
all at once. In interviews, `List.of` against `Arrays.asList`, `var` rules and `strip` against `trim` come up often.

## Three releases in one year

Java 9 reached General Availability on 21 September 2017, Java 10 on 20 March 2018 and Java 11 on 25 September 2018.
From Java 10 on, a feature release ships every six months, and JEP 322 recast the version string to fit that "time-based
release model". Oracle's support roadmap lists Java SE 8, 11, 17, 21 and 25 as LTS (long-term support) releases; 9 and
10 were each superseded by the next release.

```mermaid
flowchart LR
  j9["Java 9 (Sep 2017): modules, jshell, List.of, private interface methods"]
  j10["Java 10 (Mar 2018): var, List.copyOf, six-month releases"]
  j11["Java 11 LTS (Sep 2018): HttpClient, String methods, single-file programs, Java EE and CORBA removed"]
  j9 --> j10 --> j11
```

## Collection factories (JEP 269, Java 9) and copies (Java 10)

`List.of`, `Set.of` and `Map.of` create unmodifiable collections in one call. They "disallow null elements", `Set.of`
and `Map.of` reject duplicates "at creation time" with `IllegalArgumentException`, and every mutator throws
`UnsupportedOperationException` (line 1 of the worked example). `List.copyOf`, `Set.copyOf` and `Map.copyOf` (Java 10)
make an unmodifiable copy of any collection.

Compare `Arrays.asList`, which is fixed-size but lets you `set` elements and accepts `null`. Changing a team's
`Arrays.asList` calls to `List.of` is not a pure refactor: code that stored a `null` or called `set` will now throw.

## var (JEP 286, Java 10, and JEP 323, Java 11)

`var` declares a local variable whose type the compiler infers from the initializer:

```java
var progress = new ArrayList<Map<String, Integer>>();     // ArrayList<Map<String, Integer>>
BiFunction<Integer, Integer, Integer> best = (var a, var b) -> Math.max(a, b);   // Java 11
```

The type is still static; `var` only saves writing it. It works for local variables with an initializer, `for` loops
and try-with-resources, not for fields or method parameters. javac 25 rejects `var a;`, `var b = null;` and
`var c = {1, 2};` with "cannot infer type for local variable", and a field with "'var' is not allowed here". Use it
when the type is obvious from the right-hand side. Java 11 allowed `var` in lambda parameters (JEP 323), so that, for example,
they can carry annotations.

## Strings, streams, Optional and files

- **String (Java 11):** `isBlank`, `strip`, `stripLeading`, `stripTrailing`, `lines` and `repeat`. `trim` removes only
  characters "less than or equal to 'U+0020'"; `strip` removes all Unicode white space, so a string padded with U+2005
  keeps 8 characters after `trim` and 4 after `strip` (line 3).
- **Stream (Java 9):** `takeWhile`, `dropWhile`, `ofNullable` and a three-argument `iterate(seed, hasNext, next)` that
  stops like a `for` loop (line 4).
- **Optional:** `or`, `ifPresentOrElse` and `stream` in Java 9, `orElseThrow()` with no argument in Java 10, and
  `isEmpty` in Java 11. **Predicate.not** (Java 11) turns `filter(s -> !s.isBlank())` into
  `filter(Predicate.not(String::isBlank))`.
- **Files (Java 11):** `readString` and `writeString`. `readString` decodes "using the UTF-8 charset" unless you pass
  another one (line 5).

## HttpClient (JEP 321, Java 11)

Java 9 shipped an HTTP/2 client as an incubator module (JEP 110). JEP 321 standardised it in Java 11 as the
`java.net.http` module, with `HttpClient`, `HttpRequest` and `HttpResponse`, replacing most uses of
`HttpURLConnection`. It supports synchronous `send` and asynchronous `sendAsync`. Line 6 calls a small local server, so
the example needs no network.

## Modules (JEP 261 and JEP 200, Java 9)

Java 9 split the JDK into modules: `String` lives in `java.base`, `HttpClient` in `java.net.http` (line 7). A module
declares in `module-info.java` which modules it `requires` and which packages it `exports`. Ordinary code on the class
path keeps working in the unnamed module, so you can adopt modules later or never. What most teams noticed was
**strong encapsulation**: JEP 260 encapsulated most internal JDK APIs, and libraries that used them by reflection
needed updates.

Java 11 removed the Java EE and CORBA modules (JEP 320), which had been deprecated in Java 9. Code that used JAXB
(`java.xml.bind`) or JAX-WS from the JDK now needs those libraries as dependencies; line 7 shows `java.xml.bind` is not
in the JDK.

## Smaller changes worth knowing

- **jshell** (JEP 222, Java 9): an interactive shell for trying Java code.
- **Single-file programs** (JEP 330, Java 11): `java Hello.java` compiles and runs one source file; every worked example
  in this topic runs this way.
- **Milling Project Coin** (JEP 213, Java 9): private methods in interfaces, effectively final variables as resources in
  try-with-resources, diamond with anonymous classes, and `_` no longer allowed as an identifier (line 8).
- **G1 as the default garbage collector** on server configurations (JEP 248, Java 9), and **compact strings** (JEP 254,
  Java 9), which store Latin-1 text in one byte per character.
- **Java 11 also added** Flight Recorder (JEP 328), the no-op Epsilon collector (JEP 318), an experimental ZGC (JEP 333),
  TLS 1.3 (JEP 332), and deprecated Nashorn (JEP 335).

## Common mistakes

- Replacing `Arrays.asList` with `List.of` where the list holds `null` or is changed with `set`.
- Expecting `Set.of` with a duplicate to quietly keep one copy: it throws.
- Using `var` where the type is not obvious, such as `var result = service.process(input)`.
- Keeping `trim` for user input that can contain Unicode spaces.
- Upgrading from 8 to 11 without adding JAXB or JAX-WS dependencies that used to come with the JDK.
- Reading a file with `Files.readString` that is not UTF-8 without passing its charset.

## Worked example

`Java9To11Tour.java` runs one change per line: factories, `var`, `String` methods, `Stream` and `Optional` additions,
`Files`, `HttpClient` against a local server, modules, and the Java 9 language changes. Run it with
`java Java9To11Tour.java`.

```java
import com.sun.net.httpserver.HttpServer;
import java.io.IOException;
import java.io.StringReader;
import java.io.BufferedReader;
import java.net.InetSocketAddress;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.function.BiFunction;
import java.util.function.Predicate;
import java.util.stream.Collectors;
import java.util.stream.Stream;

public class Java9To11Tour {
    interface Scorer {
        default int bonus(int score) { return capped(score + 5); }
        default int penalty(int score) { return capped(score - 10); }
        private int capped(int s) { return Math.max(0, Math.min(100, s)); }   // Java 9: shared code, not public
    }

    static String attempt(Runnable r) {
        try { r.run(); return "ok"; } catch (RuntimeException e) { return e.getClass().getSimpleName(); }
    }

    public static void main(String[] args) throws Exception {
        // 1 collection factories (Java 9) and copies (Java 10)
        List<String> tracks = List.of("java", "spring", "sql");
        Map<String, Integer> minutes = Map.of("streams", 35, "lambdas", 30);
        System.out.println("1 " + tracks + " add: " + attempt(() -> tracks.add("go"))
                + ", null: " + attempt(() -> List.of("java", null))
                + ", Set.of duplicate: " + attempt(() -> Set.of("java", "java"))
                + ", map size " + minutes.size()
                + ", List.copyOf of an ArrayList is unmodifiable: "
                + attempt(() -> List.copyOf(new ArrayList<>(tracks)).add("go")));

        // 2 var (Java 10), also in lambda parameters (Java 11)
        var progress = new ArrayList<Map<String, Integer>>();
        progress.add(Map.of("asha", 92));
        BiFunction<Integer, Integer, Integer> best = (var a, var b) -> Math.max(a, b);
        System.out.println("2 " + progress.getClass().getSimpleName() + " " + progress + ", best " + best.apply(80, 92));

        // 3 String methods (Java 11)
        String padded = "\u2005 java \u2005";                    // U+2005 is a Unicode space, above U+0020
        System.out.println("3 trim keeps " + padded.trim().length() + " chars, strip keeps " + padded.strip().length()
                + "; isBlank " + "\u2005\t".isBlank() + "; lines " + "intro\nloops\r\nstreams".lines().count()
                + "; " + "=".repeat(5));

        // 4 Stream and Optional additions (Java 9 to 11)
        List<Integer> sorted = List.of(55, 61, 70, 88, 92, 97);
        List<Integer> powers = Stream.iterate(1, i -> i <= 100, i -> i * 3).collect(Collectors.toList());
        Optional<String> none = Optional.empty();
        System.out.println("4 iterate " + powers + ", takeWhile <80 " + sorted.stream().takeWhile(s -> s < 80)
                .collect(Collectors.toList()) + ", dropWhile <80 " + sorted.stream().dropWhile(s -> s < 80)
                .collect(Collectors.toList()) + "; or " + none.or(() -> Optional.of("fallback")).get()
                + ", isEmpty " + none.isEmpty() + "; not blank " + Stream.of("java", " ", "", "sql")
                .filter(Predicate.not(String::isBlank)).collect(Collectors.toList()));

        // 5 Files.writeString and readString (Java 11), UTF-8 unless told otherwise
        Path file = Files.createTempFile("notes", ".txt");
        Files.writeString(file, "café notes");   // é is one char but two bytes in UTF-8
        String back = Files.readString(file);
        System.out.println("5 read back equal: " + back.equals("café notes") + ", " + back.length() + " chars, "
                + Files.size(file) + " bytes");
        Files.delete(file);

        // 6 HttpClient (standard in Java 11) against a local server, so no network is needed
        HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/lessons", ex -> {
            byte[] body = "{\"count\":3}".getBytes(StandardCharsets.UTF_8);
            ex.getResponseHeaders().add("Content-Type", "application/json");
            ex.sendResponseHeaders(200, body.length);
            try (var out = ex.getResponseBody()) { out.write(body); }
        });
        server.start();
        try {
            HttpClient client = HttpClient.newHttpClient();
            HttpRequest request = HttpRequest.newBuilder(
                    URI.create("http://127.0.0.1:" + server.getAddress().getPort() + "/lessons")).build();
            HttpResponse<String> response = client.send(request, HttpResponse.BodyHandlers.ofString());
            System.out.println("6 " + response.statusCode() + " " + response.headers().firstValue("content-type").orElse("?")
                    + " " + response.body());
        } finally {
            server.stop(0);
        }

        // 7 modules (Java 9) and what Java 11 removed
        System.out.println("7 String is in " + String.class.getModule().getName() + ", HttpClient in "
                + HttpClient.class.getModule().getName() + "; java.xml.bind present: "
                + ModuleLayer.boot().findModule("java.xml.bind").isPresent() + "; feature release at least 11: "
                + (Runtime.version().feature() >= 11));

        // 8 small language changes (Java 9): private interface methods, effectively final resources, diamond
        Scorer scorer = new Scorer() {};
        BufferedReader reader = new BufferedReader(new StringReader("first line\nsecond"));
        try (reader) {                                           // no new variable needed
            Comparator<String> byLength = new Comparator<>() {   // diamond with an anonymous class
                @Override public int compare(String a, String b) { return Integer.compare(a.length(), b.length()); }
            };
            System.out.println("8 bonus " + scorer.bonus(98) + ", penalty " + scorer.penalty(4) + "; read \""
                    + reader.readLine() + "\"; shortest " + Stream.of("streams", "var", "modules").min(byLength).get());
        }
    }
}
```

Output on JDK 25 (JDK 21 gives the same):

```text
1 [java, spring, sql] add: UnsupportedOperationException, null: NullPointerException, Set.of duplicate: IllegalArgumentException, map size 2, List.copyOf of an ArrayList is unmodifiable: UnsupportedOperationException
2 ArrayList [{asha=92}], best 92
3 trim keeps 8 chars, strip keeps 4; isBlank true; lines 3; =====
4 iterate [1, 3, 9, 27, 81], takeWhile <80 [55, 61, 70], dropWhile <80 [88, 92, 97]; or fallback, isEmpty true; not blank [java, sql]
5 read back equal: true, 10 chars, 11 bytes
6 200 application/json {"count":3}
7 String is in java.base, HttpClient in java.net.http; java.xml.bind present: false; feature release at least 11: true
8 bonus 100, penalty 0; read "first line"; shortest var
```

Line 5's `café notes` has 10 characters but 11 bytes, because `é` takes two bytes in UTF-8.

## Practice and self-review

1. Write the Java 8 version of line 4's `iterate` call, and say why the Java 9 version needs no `limit`.
2. Change line 1 to use `Arrays.asList` and call `set(0, "kotlin")`, then `add("go")`, and compare the results.
3. Try `var` for a field and for a method parameter and read the compiler errors.
4. The Practice room exercise for this lesson asks you to read a settings file with the Java 11 `Files` and `String`
   methods into an unmodifiable map.

Self-review: what did Java 11 remove that a Java 8 application might depend on, and how do you put it back?

## References

- [JDK 9 project page (General Availability date and JEP list)](https://openjdk.org/projects/jdk9/)
- [JDK 10 project page](https://openjdk.org/projects/jdk/10/)
- [JDK 11 project page](https://openjdk.org/projects/jdk/11/)
- [Oracle Java SE Support Roadmap (LTS releases)](https://www.oracle.com/java/technologies/java-se-support-roadmap.html)
- [JEP 269: Convenience Factory Methods for Collections](https://openjdk.org/jeps/269)
- [JEP 286: Local-Variable Type Inference](https://openjdk.org/jeps/286)
- [JEP 321: HTTP Client (Standard)](https://openjdk.org/jeps/321)
- [JEP 261: Module System](https://openjdk.org/jeps/261)
- [JEP 320: Remove the Java EE and CORBA Modules](https://openjdk.org/jeps/320)
- [JEP 213: Milling Project Coin](https://openjdk.org/jeps/213)
- [JEP 322: Time-Based Release Versioning](https://openjdk.org/jeps/322)
- [List (JDK 25 API): unmodifiable lists](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/List.html)
- [String (JDK 25 API): strip, trim, isBlank, lines, repeat](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/lang/String.html)
- [Files (JDK 25 API): readString and writeString](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/nio/file/Files.html)
- [HttpClient (JDK 25 API)](https://docs.oracle.com/en/java/javase/25/docs/api/java.net.http/java/net/http/HttpClient.html)
- [JLS 25, 14.4: Local variable declarations](https://docs.oracle.com/javase/specs/jls/se25/html/jls-14.html#jls-14.4)
