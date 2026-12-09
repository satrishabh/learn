**Baseline:** Java 25; everything here behaves the same on Java 21. **Prerequisites:** "Exceptions: checked and
unchecked, try-with-resources, chaining and what not to catch" and "Streams: pipelines, laziness and collectors".

## What you will learn

- `Path` for file names and `Files` for everything that touches the disk.
- Reading and writing text: `readString` and `writeString` (since Java 11) for small files, buffered readers and
  writers and `Files.lines` for large ones.
- Why streams from `Files.lines`, `Files.list` and `Files.walk` must be closed, and how try-with-resources does it.
- Charsets: why text is bytes plus an encoding, and what UTF-8 by default (since Java 18, JEP 400) changed.
- Replacing a file safely, and the pitfalls of Java serialization.

Where this shows up: importing and exporting CSV files, reading configuration, writing reports and logs, and
uploads. Interviews ask "what is the difference between `Files.readAllLines` and `Files.lines`?", "why do you need
try-with-resources here?" and "why is Java deserialization dangerous?".

## Path and Files

A `Path` is only a name: creating one doesn't check that the file exists (line 1 of the worked example). Build one with
`Path.of("course", "lessons.csv")` (since Java 11), or `dir.resolve("lessons.csv")` from a directory. The `Paths`
Javadoc recommends `Path.of` over `Paths.get`, "as this class may be deprecated in a future release".

- `normalize()` returns the path "with redundant name elements eliminated", such as `.` and a `name/..` pair;
  `getFileName()` and `getParent()` split it up. `normalize` doesn't touch the disk, and the Javadoc warns that removing `..` "may result in
  the path that locates a different file" (when links are involved).
- `toString()` uses the platform's separator: `\` on Windows and `/` on Linux. Don't build paths by joining strings
  with `"/"`; use `resolve` or `Path.of` with several parts.

The static methods of `java.nio.file.Files` do the work: `exists`, `size`, `createDirectories`, `createTempFile`,
`copy`, `move`, `delete`, and all the reading and writing below. They throw the checked `IOException`.

## Reading and writing text

Text in a file is bytes. Writing encodes characters into bytes with a **charset**; reading decodes them back with a
charset. If the two charsets differ, the text comes back wrong.

```mermaid
flowchart LR
    accTitle: Text in a file is bytes plus a charset
    accDescr: A String is encoded into bytes with a charset when writing. The bytes are stored in the file. Reading decodes the bytes back into a String with a charset. If the charset used for reading differs from the one used for writing, the String comes back wrong or decoding fails.
    S["String: caf#233;"] -->|"encode (UTF-8)"| B["bytes: 63 61 66 C3 A9"]
    B --> F[("file")]
    F -->|"decode (UTF-8)"| R["caf#233;"]
    F -->|"decode (ISO-8859-1)"| W["caf#195;#169;"]
```

| Need | Method | Notes |
|---|---|---|
| small file into one `String` | `Files.readString(path)` (11) | UTF-8; the Javadoc warns of `OutOfMemoryError` for very large files |
| small file into a `List` | `Files.readAllLines(path)` | "not intended for reading in large files" |
| large file, line by line | `Files.lines(path)` | lazy `Stream<String>`; must be closed |
| large file, your own loop | `Files.newBufferedReader(path)` | close with try-with-resources |
| write a `String` | `Files.writeString(path, text, options...)` (11) | UTF-8 |
| write many lines | `Files.newBufferedWriter(path, options...)` | close to flush |

**Open options.** With no options, writing "works as if the CREATE, TRUNCATE_EXISTING, and WRITE options are
present": the file is created if missing and **emptied** if it exists. Pass `StandardOpenOption.APPEND` to add to the
end instead. Line 2 writes twice and then appends: the first write is gone.

**All of these methods default to UTF-8** when you give no charset. Pass a `Charset` (such as
`StandardCharsets.ISO_8859_1`) when the file uses something else.

## Close what you open

`Files.lines`, `Files.list` and `Files.walk` return streams that hold an open file or directory. The `Files.lines`
Javadoc says: "The returned stream contains a reference to an open file. The file is closed by closing the stream",
and its API note says it "must be used within a try-with-resources statement or similar control structure". A stream
is `AutoCloseable`, so:

```java
try (Stream<String> lines = Files.lines(log)) {
    long views = lines.filter(l -> l.equals("lesson-3")).count();
}
```

Forgetting this leaves the file open after you have finished with it. `readString`, `readAllLines` and `writeString` close the file themselves.

Errors after the stream is returned arrive as `UncheckedIOException`, because stream operations can't throw checked
exceptions: the Javadoc says an I/O error or "a malformed or unmappable byte sequence" while reading "is wrapped in an
UncheckedIOException".

## Charsets and UTF-8 by default

Before Java 18 the JDK chose the default charset at startup "based upon the run-time environment: the operating
system, the user's locale, and other factors" (JEP 400). Its example is a UTF-8 file written on macOS and corrupted
when read with `new FileReader(...)`, with no charset, on Windows. JEP 400 (Java
18) made UTF-8 the default: `Charset.defaultCharset()` "is UTF-8, unless changed in an implementation specific
manner", and the JDK's implementation note says `-Dfile.encoding=COMPAT` restores the old behaviour.

Line 5 shows both failure modes:

- `"café"` is 5 bytes in UTF-8 (`é` takes two). Decoding them as ISO-8859-1 gives 5 characters, `cafÃ©`: no error,
  just wrong text. This is how "mojibake" reaches a database.
- ISO-8859-1 bytes read as UTF-8 are not valid UTF-8, and `readString` throws `MalformedInputException`.

One exception to UTF-8 everywhere: `System.out` encodes with the `stdout.encoding` property, which follows the
console. The worked example prints non-ASCII characters as `\u` escapes so its output is the same on every machine.

## Replacing a file safely

Writing straight over an important file leaves a half-written file if the program dies in the middle. Write a
temporary file in the same directory, then move it over the target (line 6). With
`StandardCopyOption.ATOMIC_MOVE`, the move "is performed as an atomic file system operation", and if that isn't
possible, for example across file stores, it throws `AtomicMoveNotSupportedException`. The Javadoc adds that when the
target exists, "it is implementation specific if the existing file is replaced" or the move fails, so test it on the
platforms you deploy to.

## Serialization pitfalls

`ObjectOutputStream` and `ObjectInputStream` turn objects marked `Serializable` into bytes and back (line 8). The
JDK's own documentation is blunt about reading them: the `ObjectInputStream` Javadoc says "Deserialization of untrusted
data is inherently dangerous and should be avoided", and the Secure Coding Guidelines say serialization "sidesteps the
field access control mechanisms of the Java language".

- **Don't deserialize data you don't control.** For files, APIs and messages, use JSON or another data format with an
  explicit schema.
- **If you must, filter it.** `ObjectInputFilter` (since Java 9, JEP 290) accepts or rejects classes before they are
  created. Line 8's filter `FilesAndIo$Progress;java.lang.String;!*` accepts the record and rejects the list with
  `filter status: REJECTED`. Java 17 added JVM-wide filter factories (JEP 415).
- **Declare `serialVersionUID`** on serializable classes; the `Serializable` Javadoc says the computed default "is
  highly sensitive to class details" and can cause `InvalidClassException` after a recompile.
- **Records deserialize through their canonical constructor**, so the record's validation runs on the data being read.

## Common mistakes

- `Files.lines`, `Files.list` or `Files.walk` without try-with-resources.
- `readAllLines` or `readString` on a file that may be gigabytes.
- `writeString` where you meant to append.
- Building paths with `+ "/" +`.
- Reading with a different charset from the one the file was written in, or relying on the default charset for files
  from another system.
- Overwriting an important file in place instead of writing a temporary file and moving it.
- Deserializing untrusted bytes with `ObjectInputStream`.

## Worked example

`FilesAndIo.java` works in a temporary directory and deletes it at the end. It prints paths with `/` and non-ASCII
characters as escapes, so the output is the same on Windows and Linux.

```java
import java.io.BufferedWriter;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InvalidClassException;
import java.io.ObjectInputFilter;
import java.io.ObjectInputStream;
import java.io.ObjectOutputStream;
import java.io.Serializable;
import java.nio.charset.Charset;
import java.nio.charset.MalformedInputException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.nio.file.StandardOpenOption;
import java.util.List;
import java.util.stream.Collectors;
import java.util.stream.Stream;

public class FilesAndIo {
    record Progress(String learner, int lessonsDone) implements Serializable {}

    // Path.toString uses the platform's separator; join the names with "/" so the output is the same everywhere.
    static String slash(Path p) {
        return Stream.iterate(0, i -> i < p.getNameCount(), i -> i + 1)
                .map(i -> p.getName(i).toString()).collect(Collectors.joining("/"));
    }

    // System.out encodes for the console, which differs between machines; show non-ASCII characters as escapes.
    static String escape(String s) {
        return s.chars().mapToObj(c -> c < 128 ? String.valueOf((char) c) : String.format("\\u%04x", c))
                .collect(Collectors.joining());
    }

    public static void main(String[] args) throws IOException, ClassNotFoundException {
        // 1 Paths are just names until you touch the file system.
        Path notes = Path.of("course", "notes", "..", "lessons.csv");
        System.out.println("1 " + slash(notes) + " -> " + slash(notes.normalize())
                + "; file name " + notes.getFileName() + "; exists: " + Files.exists(notes));

        Path dir = Files.createTempDirectory("learn-io");
        Path csv = dir.resolve("lessons.csv");

        // 2 Small files: writeString and readString (UTF-8). Writing again replaces the content unless you APPEND.
        Files.writeString(csv, "title,minutes\nStreams,40\n");
        Files.writeString(csv, "title,minutes\nRecords,25\n");
        Files.writeString(csv, "Generics,55\nDates,35\n", StandardOpenOption.APPEND);
        System.out.println("2 " + Files.readString(csv).lines().toList());

        // 3 Large files: a BufferedWriter, and a lazy stream of lines that must be closed.
        Path log = dir.resolve("views.log");
        try (BufferedWriter out = Files.newBufferedWriter(log)) {
            for (int i = 1; i <= 100_000; i++) {
                out.write("lesson-" + (i % 7) + "\n");
            }
        }
        try (Stream<String> lines = Files.lines(log)) {
            long views = lines.filter(l -> l.equals("lesson-3")).count();
            System.out.println("3 " + Files.size(log) + " bytes, lesson-3 viewed " + views + " times");
        }

        // 4 Parse the CSV, skipping the header.
        try (Stream<String> lines = Files.lines(csv)) {
            int total = lines.skip(1).map(l -> l.split(",")).mapToInt(f -> Integer.parseInt(f[1])).sum();
            System.out.println("4 total minutes " + total);
        }

        // 5 Charsets: the bytes are the same, the decoding is not.
        Path cafe = dir.resolve("cafe.txt");
        Files.writeString(cafe, "café");
        System.out.println("5 " + Files.size(cafe) + " bytes; as UTF-8: " + escape(Files.readString(cafe))
                + "; as ISO-8859-1: " + escape(Files.readString(cafe, StandardCharsets.ISO_8859_1)));
        Files.writeString(cafe, "café", StandardCharsets.ISO_8859_1);
        try {
            Files.readString(cafe);
        } catch (MalformedInputException e) {
            System.out.println("  ISO-8859-1 bytes read as UTF-8: " + e);
        }
        System.out.println("  default charset " + Charset.defaultCharset());

        // 6 Replace a file in one step: write a temporary file, then move it over the target.
        Path tmp = Files.createTempFile(dir, "lessons", ".tmp");
        Files.writeString(tmp, "title,minutes\nOptional,30\n");
        Files.move(tmp, csv, StandardCopyOption.ATOMIC_MOVE);
        System.out.println("6 " + Files.readAllLines(csv) + ", temp file left: " + Files.exists(tmp));

        // 7 Listing a directory is also a stream that holds an open handle.
        try (Stream<Path> files = Files.list(dir)) {
            System.out.println("7 " + files.map(p -> p.getFileName().toString()).sorted().toList());
        }

        // 8 Serialization round trip, then a filter that only accepts Progress.
        ByteArrayOutputStream bytes = new ByteArrayOutputStream();
        try (ObjectOutputStream out = new ObjectOutputStream(bytes)) {
            out.writeObject(new Progress("asha", 12));
            out.writeObject(List.of(1, 2, 3));
        }
        try (ObjectInputStream in = new ObjectInputStream(new ByteArrayInputStream(bytes.toByteArray()))) {
            in.setObjectInputFilter(ObjectInputFilter.Config.createFilter("FilesAndIo$Progress;java.lang.String;!*"));
            System.out.println("8 read back " + in.readObject());
            try {
                in.readObject();
            } catch (InvalidClassException e) {
                System.out.println("  the list was refused: " + e.getMessage());
            }
        }

        // Clean up the temporary directory.
        try (Stream<Path> files = Files.list(dir)) {
            for (Path p : files.toList()) Files.delete(p);
        }
        Files.delete(dir);
    }
}
```

Output on JDK 25 (the same on JDK 21):

```text
1 course/notes/../lessons.csv -> course/lessons.csv; file name lessons.csv; exists: false
2 [title,minutes, Records,25, Generics,55, Dates,35]
3 900000 bytes, lesson-3 viewed 14286 times
4 total minutes 115
5 5 bytes; as UTF-8: caf\u00e9; as ISO-8859-1: caf\u00c3\u00a9
  ISO-8859-1 bytes read as UTF-8: java.nio.charset.MalformedInputException: Input length = 1
  default charset UTF-8
6 [title,minutes, Optional,30], temp file left: false
7 [cafe.txt, lessons.csv, views.log]
8 read back Progress[learner=asha, lessonsDone=12]
  the list was refused: filter status: REJECTED
```

What to notice:

- **Line 1:** a `Path` to a file that doesn't exist is fine; only `Files` methods touch the disk.
- **Line 2:** the second `writeString` replaced `Streams,40`; `APPEND` added two lines.
- **Line 3:** 100,000 lines were counted through a stream without holding them all in memory.
- **Line 5:** the same 5 bytes decode to `café` or `cafÃ©`; the reverse mistake throws.
- **Line 6:** the temporary file became `lessons.csv` in one move.
- **Line 8:** the filter let the record through and refused the list before creating it.

## Practice and self-review

1. Rewrite line 3 with `Files.newBufferedReader` and a `readLine()` loop. Which version is easier to get right?
2. Write `views.log` with `StandardCharsets.UTF_16` and read it with `Files.lines(log)`. What do you get?
3. Change the filter in line 8 to `!*`. Which object is refused now?
4. The Practice room exercise for this lesson asks you to import a CSV file of lesson results and write a report
   safely.

Self-review: can you explain why `readString` and `lines` need different handling for a large file?

## References

- [Files (JDK 25 API): readString and writeString (since 11), readAllLines, lines, list, newBufferedReader, newBufferedWriter, default open options, ATOMIC_MOVE](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/nio/file/Files.html)
- [Path (JDK 25 API): of (since 11), resolve, normalize, getFileName](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/nio/file/Path.html)
- [Paths (JDK 25 API): prefer Path.of](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/nio/file/Paths.html)
- [StandardOpenOption (JDK 25 API)](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/nio/file/StandardOpenOption.html)
- [StandardCopyOption (JDK 25 API): ATOMIC_MOVE](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/nio/file/StandardCopyOption.html)
- [Charset (JDK 25 API): defaultCharset is UTF-8, file.encoding=COMPAT](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/nio/charset/Charset.html)
- [StandardCharsets (JDK 25 API)](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/nio/charset/StandardCharsets.html)
- [UncheckedIOException (JDK 25 API)](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/io/UncheckedIOException.html)
- [System (JDK 25 API): System.out uses stdout.encoding](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/lang/System.html)
- [JEP 400: UTF-8 by Default (Java 18)](https://openjdk.org/jeps/400)
- [ObjectInputStream (JDK 25 API): deserialization of untrusted data, setObjectInputFilter (since 9)](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/io/ObjectInputStream.html)
- [ObjectInputFilter.Config (JDK 25 API): createFilter pattern syntax](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/io/ObjectInputFilter.Config.html)
- [Serializable (JDK 25 API): declare serialVersionUID](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/io/Serializable.html)
- [Record (JDK 25 API): records deserialize through the canonical constructor](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/lang/Record.html)
- [JEP 290: Filter Incoming Serialization Data (Java 9)](https://openjdk.org/jeps/290)
- [JEP 415: Context-Specific Deserialization Filters (Java 17)](https://openjdk.org/jeps/415)
- [Secure Coding Guidelines for Java SE: serialization and deserialization](https://www.oracle.com/java/technologies/javase/seccodeguide.html)
