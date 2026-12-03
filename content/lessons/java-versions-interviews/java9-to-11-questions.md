**Baseline:** Java 9 (September 2017), 10 (March 2018) and 11 LTS (25 September 2018); the example runs on Java 21. **Prerequisites:** the previous two lessons.

Java 11 was the first LTS after Java 8, so "what changed between 8 and 11" is one of the most common version questions. The answer has three parts: the module system, a set of small but heavily used APIs, and things that were removed.

## What arrived, release by release

| Release | Feature | JEP |
|---|---|---|
| 9 | Module system (JPMS), modular JDK | 261, 200 |
| 9 | `List.of`, `Set.of`, `Map.of` | 269 |
| 9 | JShell | 222 |
| 9 | Private interface methods, `try` with effectively final resources | 213 |
| 9 | Compact strings (Latin-1 strings use one byte per char) | 254 |
| 9 | G1 becomes the default collector | 248 |
| 9 | `javac --release`, multi-release JARs, `jlink` | 247, 238, 282 |
| 10 | `var` for local variables | 286 |
| 10 | Time-based release versioning | 322 |
| 11 | Standard `HttpClient` in `java.net.http` | 321 |
| 11 | `var` in lambda parameters | 323 |
| 11 | `java Hello.java` runs a single source file | 330 |
| 11 | Flight Recorder in OpenJDK, TLS 1.3, Epsilon GC, experimental ZGC | 328, 332, 318, 333 |
| 11 | Java EE and CORBA modules removed; Nashorn deprecated | 320, 335 |

Smaller APIs you'll be asked about: `Stream.takeWhile`, `dropWhile`, `ofNullable` and three-argument `iterate` (9); `Optional.or`, `ifPresentOrElse`, `stream` (9); `List.copyOf`, `Collectors.toUnmodifiableList` and the no-argument `Optional.orElseThrow()`, a clearer name for `get()` (10); `String.isBlank`, `lines`, `strip`, `repeat`, `Files.readString`/`writeString`, `Predicate.not`, `Optional.isEmpty` and `Collection.toArray(String[]::new)` (11).

## The module system in five lines

A module is a named set of packages with a `module-info.java`:

```java
module com.shop.orders {
    requires java.net.http;                  // modules this one reads
    exports com.shop.orders.api;             // public types usable by other modules
    opens com.shop.orders.model to com.fasterxml.jackson.databind;  // deep reflection allowed at run time
}
```

- **Strong encapsulation:** a `public` class in a package that isn't exported is not accessible from other modules. `exports` gives compile-time and run-time access to public members. `opens` also allows reflection on private members, which frameworks need.
- Code on the **class path** lives in the **unnamed module**, which reads every module. That's why most applications ran unchanged on Java 9.
- A plain JAR on the module path becomes an **automatic module**, named from its `Automatic-Module-Name` manifest entry or its file name.
- Two named modules can't contain the same package (**split packages**).
- `jlink` builds a trimmed runtime image containing only the modules an application needs.

## Starter questions

**Q: What does `var` do, and where can you use it?**
It asks the compiler to infer a local variable's type from its initialiser (Java 10, JEP 286). The type is still static: `var names = List.of("a")` is a `List<String>` for ever. It works for local variables with an initialiser, `for` loops and `try`-with-resources, but not for fields, method parameters or return types. `var` is a reserved type name, not a keyword, so `int var = 3` still compiles.

**Q: How is `List.of` different from `Arrays.asList`?**
`List.of` is unmodifiable: `add`, `set` and `remove` all throw `UnsupportedOperationException`. It rejects `null` elements. `Arrays.asList` is a fixed-size view over an array: `set` works and writes through to the array, `add` doesn't, and `null` is allowed.

**Q: What is JShell?**
A read-eval-print loop for Java (Java 9, JEP 222). You type expressions and see results immediately, which is useful for checking an API's behaviour during an interview take-home or a debugging session.

**Q: What new methods did `String` get in Java 11?**
`isBlank`, `lines`, `strip`, `stripLeading`, `stripTrailing` and `repeat`. `strip` removes all Unicode whitespace, while the old `trim` removes only characters up to U+0020, so an em space survives `trim`.

## Beginner questions

**Q: What happens with `Set.of("a", "a")` and `Map.of` with a duplicate key?**
Both throw `IllegalArgumentException` at creation. That surprises people who expect set semantics to drop the duplicate. Their iteration order is also unspecified and can differ between runs, so never rely on it in tests.

**Q: What does `List.of(1, 2).contains(null)` do?**
It throws `NullPointerException`, because these collections reject `null` even in queries. `new ArrayList<>(...).contains(null)` returns `false`. It's a real migration bug when a `List.of` replaces an `ArrayList` in code that checks for `null`.

**Q: What does `var list = new ArrayList<>();` infer?**
`ArrayList<Object>`, because the diamond has nothing to infer from. You can then add a `String` and an `Integer`. With `var`, put the type argument on the right: `new ArrayList<String>()`.

**Q: Why would you write `(var x, var y) -> x + y`?**
To put annotations on lambda parameters, such as `(@NonNull var x, var y)`, without spelling out the types (Java 11, JEP 323). You can't mix `var` and implicit parameters in one lambda.

## Intermediate questions

**Q: How should you use the Java 11 `HttpClient` in a service?**
Build one client and reuse it: it's immutable once built and holds a connection pool. Set `connectTimeout` on the client and `timeout` on each request: the Javadoc says a request with no timeout can block for ever. Use `send` for blocking calls (cheap on virtual threads) or `sendAsync`, which returns a `CompletableFuture`. The client doesn't follow redirects by default (`Redirect.NEVER`). It prefers HTTP/2 and falls back to HTTP/1.1 when the server doesn't upgrade, which is why the example prints `HTTP_1_1`.

**Q: What is the difference between `exports` and `opens`?**
`exports` makes a package's public types usable at compile and run time. `opens` makes all of a package's members, including private ones, available to reflection at run time, but not to compile-time access. A JPA entity package typically needs `opens` to the persistence provider. `opens` without `exports` keeps the package out of other modules' source code.

**Q: Did Java 9 break applications that used JDK internal classes?**
Mostly not at first. From 9 to 15, class-path code could still reflect into JDK internals, with a warning on first use (`--illegal-access=permit`). Java 16 denied it by default and Java 17 removed the switch (JEPs 396 and 403). Critical internal APIs such as `sun.misc.Unsafe` remain available through the `jdk.unsupported` module.

**Q: Why did `Stream.iterate` get a three-argument form?**
`Stream.iterate(seed, next)` is infinite, so it needed a `limit` or a short-circuit. `Stream.iterate(1, n -> n < 100, n -> n * 3)` reads like a `for` loop and stops on its own (Java 9).

## Final-round questions

**Q: Would you modularise a Spring Boot service with `module-info.java`?**
Usually not. The benefits, strong encapsulation between your own packages and a smaller `jlink` image, are real but small for one deployable, and the cost is real: every reflective framework needs `opens`, and split packages in old libraries break. Modules pay off for libraries and platforms that want enforced API boundaries. You get the encapsulated JDK either way.

**Q: A team replaced `new ArrayList<>(Arrays.asList(...))` with `List.of(...)` everywhere. Production broke. Name three likely causes.**
Code that later mutates the list now gets `UnsupportedOperationException`. Any `null` element, from a nullable field, now throws `NullPointerException` at creation. And `contains(null)` or `indexOf(null)` checks now throw. A fourth: a test asserted the iteration order of a `Set.of`.

**Q: What does the single-file launcher change for scripts and interviews?**
`java Tool.java` compiles in memory and runs (Java 11, JEP 330), and Java 22 extended it to programs made of several source files (JEP 458). On Unix, a file without the `.java` suffix can start with a `#!` line that runs `java --source N`. It removes the build step for small tools and coding exercises, but it isn't a replacement for a build when you have dependencies.

## Worked example

Save as `Java11Features.java`. It starts the JDK's built-in HTTP server on a free local port and calls it with `HttpClient`, so no network is needed.

```java
import com.sun.net.httpserver.HttpServer;
import java.net.InetSocketAddress;
import java.net.URI;
import java.net.http.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.time.Duration;
import java.util.*;
import java.util.function.Predicate;
import java.util.stream.*;

public class Java11Features {
    public static void main(String[] args) throws Exception {
        var names = List.of("asha", "ravi");                  // Java 9 factory, Java 10 var
        try {
            names.add("meera");
        } catch (UnsupportedOperationException e) {
            System.out.println("List.of is unmodifiable");
        }
        try {
            List.of("a", null);
        } catch (NullPointerException e) {
            System.out.println("List.of rejects null");
        }
        var mutable = new ArrayList<>(names);
        var copy = List.copyOf(mutable);                       // Java 10: an unmodifiable snapshot
        mutable.add("meera");
        System.out.println(copy + " " + mutable);

        String text = "  alpha\n\n  beta  \n";
        System.out.println(text.lines().filter(Predicate.not(String::isBlank)).map(String::strip).toList());
        System.out.println("ab".repeat(3) + " " + " x ".strip().length() + " " + " x ".trim().length());

        System.out.println(Stream.iterate(1, n -> n < 100, n -> n * 3).toList());
        System.out.println(Stream.of(2, 4, 6, 7, 8).takeWhile(n -> n % 2 == 0).toList()
                + " " + Stream.of(2, 4, 6, 7, 8).dropWhile(n -> n % 2 == 0).toList());

        Optional<String> none = Optional.empty();
        System.out.println(none.isEmpty() + " " + none.or(() -> Optional.of("fallback")).get());

        Path file = Files.createTempFile("demo", ".txt");
        Files.writeString(file, "héllo");              // always UTF-8 unless you pass a charset
        System.out.println(Files.readString(file).equals("héllo") + " " + Files.size(file) + " bytes");
        Files.delete(file);

        HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/ping", exchange -> {
            byte[] body = "pong".getBytes(StandardCharsets.UTF_8);
            exchange.sendResponseHeaders(200, body.length);
            try (var out = exchange.getResponseBody()) { out.write(body); }
        });
        server.start();
        try {
            HttpClient client = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(2)).build();
            HttpRequest request = HttpRequest.newBuilder(
                    URI.create("http://127.0.0.1:" + server.getAddress().getPort() + "/ping"))
                    .timeout(Duration.ofSeconds(2)).GET().build();
            HttpResponse<String> response = client.send(request, HttpResponse.BodyHandlers.ofString());
            System.out.println(response.statusCode() + " " + response.body() + " " + response.version());
        } finally {
            server.stop(0);
        }
    }
}
```

Run `java Java11Features.java`. Expected output:

```text
List.of is unmodifiable
List.of rejects null
[asha, ravi] [asha, ravi, meera]
[alpha, beta]
ababab 1 3
[1, 3, 9, 27, 81]
[2, 4, 6] [7, 8]
true fallback
true 6 bytes
200 pong HTTP_1_1
```

`strip` removed the em spaces (U+2003) and `trim` didn't. `"héllo"` is 6 bytes because `é` takes two bytes in UTF-8, and `Files.writeString` always uses UTF-8 unless you pass a charset. `Stream.toList()` is Java 16, used here for brevity.

## Practise it

**Practice:** Write a small `module-info.java` for a library with an `api` package and an `internal` package, and a consumer that tries to import a class from `internal`. Compile both with `javac --module-source-path` and read the error. Then explain aloud, in under a minute, when you would and wouldn't use modules in an application.

## References
- [JEP 261: Module System](https://openjdk.org/jeps/261)
- [JEP 269: Convenience Factory Methods for Collections](https://openjdk.org/jeps/269)
- [JEP 286: Local-Variable Type Inference](https://openjdk.org/jeps/286)
- [JEP 321: HTTP Client](https://openjdk.org/jeps/321)
- [`HttpClient` (Java SE 21)](https://docs.oracle.com/en/java/javase/21/docs/api/java.net.http/java/net/http/HttpClient.html)
