**Baseline:** Java 25, JMH 1.37 (the latest release on Maven Central), Maven 3.9 with maven-compiler-plugin 3.16.0.
No preview features. The example also builds and runs on Java 21 with `-Dmaven.compiler.release=21`.
**Prerequisites:** "JVM deep dive: class loading, memory and JIT" and "Performance lab: JFR, GC logs and memory
budgets" in this topic.

## What you will learn
- Why timing a loop with `System.nanoTime()` gives numbers you can't trust, and what JMH does about it.
- Set up a JMH project with Maven, and why JDK 25 needs the annotation processor named explicitly.
- Write benchmarks with `@Benchmark`, `@State`, `@Param` and `@Setup`, and read the score and error JMH reports.
- Spot dead-code elimination, and keep results alive by returning them or passing them to a `Blackhole`.

## Why a stopwatch loop is not enough
The JVM starts by interpreting your code, then compiles hot methods with the JIT, using a profile of how the code
ran so far. A loop timed with `System.nanoTime()` measures a mix of all of that: early iterations run slowly, later
ones run compiled code, and the switch happens at a moment you don't control. Worse, the JIT may notice that a
result is never used and remove the work that produced it. The loop then reports how fast the JVM can do nothing.

JMH (the Java Microbenchmark Harness, an OpenJDK project) handles these effects for you. Its README recommends a
standalone Maven project for benchmarks and says running them from the IDE is "generally not recommended". It also
warns that a harness does not remove the pitfalls by itself, which is why its samples are worth reading.

## How a JMH run works
You write benchmark methods with annotations. At compile time, JMH's annotation processor generates the code that
calls them in measured loops, plus a list of benchmarks in `META-INF/BenchmarkList`. `org.openjdk.jmh.Main` reads
that list and runs each benchmark, once for each combination of `@Param` values:

```mermaid
flowchart TD
  A["javac with the JMH annotation processor"] --> B["Generated benchmark code and META-INF/BenchmarkList"]
  B --> C["org.openjdk.jmh.Main"]
  C --> D["Fork a fresh JVM for one benchmark and one set of parameters"]
  D --> E["@Setup methods prepare the state"]
  E --> F["Warm-up iterations: results discarded"]
  F --> G["Measurement iterations: results kept"]
  G --> H["Score and error for that benchmark"]
  H --> C
```

**Forks.** JMH runs each benchmark in a new JVM. Its forking sample explains why: the JVM optimises from profiles,
and benchmarks run in one JVM mix their profiles together, so the second benchmark can be slowed down by what the
first one taught the JIT. `@Fork(1)` means one fresh JVM per benchmark; use more forks to see how much the results
move between JVMs.

**Warm-up and measurement.** `@Warmup` iterations let the JIT compile the code; their numbers are thrown away.
`@Measurement` iterations are the ones reported.

**State.** Benchmark inputs live in a class annotated with `@State`. With `Scope.Benchmark`, all threads running the
benchmark share one instance; with `Scope.Thread`, each thread gets its own copy. `@Setup` methods prepare the state
outside the measured code, so building a 10,000-element list is not part of the time.

**Parameters.** `@Param` on a state field runs the benchmark once for each value. You can override the values from
the command line, for example `-p completed=100`.

## The annotation processor on JDK 25
The JDK 25 `javac` documentation says that, without a `-proc` option, annotation processing runs only if at least
one other option configures it explicitly, such as `-processor` or `--processor-path`. A processor that is only
on the class path is not run. JDK 21 still ran it, with a note that a future release of javac may stop doing so.
With the processor only on the class path, JDK 25 generates nothing, and `org.openjdk.jmh.Main` fails:

```text
Exception in thread "main" java.lang.RuntimeException: ERROR: Unable to find the resource: /META-INF/BenchmarkList
```

With Maven, list the processor in the compiler plugin's `annotationProcessorPaths`. The plugin documentation says
that when it is set, the compiler looks for processors only there. On the command line, `-proc:full` or
`--processor-path` does the same job.

## Common mistakes
- **Dropping the result.** A benchmark that computes a value and ignores it can be measured as almost no time,
  because the JIT may remove the work. Return the result, or pass it to `Blackhole.consume`.
- **Trusting one JVM.** The worked example below shows a discarded `Math.log` call removed on JDK 25 and kept on
  JDK 21. A broken benchmark can look right on one JDK and wrong on the next.
- **Setup inside the benchmark.** Building the input in the `@Benchmark` method adds that cost to every call. Use a
  `@State` class and `@Setup`.
- **Constant inputs.** If the input is a compile-time constant, the JIT can compute the answer once. Keep inputs in
  state fields.
- **Reading the score without the error.** A difference smaller than the two error bars is not a result.
- **Benchmarking from the IDE, or on a busy laptop.** Other work on the machine shows up in the numbers. Run from the
  command line on a quiet machine and repeat the run.

## Worked example
A learning app checks "has this learner completed lesson X?" with the completed IDs in a list or a set. The first
benchmark compares the two for 10 and 10,000 completed lessons. The second measures `Math.log` three ways, and only
some of them are safe.

Create a Maven project. `pom.xml`:

```xml
<?xml version="1.0" encoding="UTF-8"?>
<project xmlns="http://maven.apache.org/POM/4.0.0"
         xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
         xsi:schemaLocation="http://maven.apache.org/POM/4.0.0 https://maven.apache.org/xsd/maven-4.0.0.xsd">
  <modelVersion>4.0.0</modelVersion>
  <groupId>learn</groupId>
  <artifactId>learn-benchmarks</artifactId>
  <version>1.0</version>

  <properties>
    <project.build.sourceEncoding>UTF-8</project.build.sourceEncoding>
    <maven.compiler.release>25</maven.compiler.release>
    <jmh.version>1.37</jmh.version>
  </properties>

  <dependencies>
    <dependency>
      <groupId>org.openjdk.jmh</groupId>
      <artifactId>jmh-core</artifactId>
      <version>${jmh.version}</version>
    </dependency>
  </dependencies>

  <build>
    <plugins>
      <plugin>
        <groupId>org.apache.maven.plugins</groupId>
        <artifactId>maven-compiler-plugin</artifactId>
        <version>3.16.0</version>
        <configuration>
          <!-- JMH generates the benchmark code with an annotation processor. Naming it here makes javac run it. -->
          <annotationProcessorPaths>
            <path>
              <groupId>org.openjdk.jmh</groupId>
              <artifactId>jmh-generator-annprocess</artifactId>
              <version>${jmh.version}</version>
            </path>
          </annotationProcessorPaths>
        </configuration>
      </plugin>
      <plugin>
        <groupId>org.apache.maven.plugins</groupId>
        <artifactId>maven-dependency-plugin</artifactId>
        <version>3.11.0</version>
      </plugin>
    </plugins>
  </build>
</project>
```

`src/main/java/learn/CompletedLessonsBenchmark.java`:

```java
package learn;

import org.openjdk.jmh.annotations.*;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.concurrent.TimeUnit;

/** "Has this learner completed lesson X?" with the completed IDs in a list or in a set. */
@State(Scope.Benchmark)
@BenchmarkMode(Mode.AverageTime)
@OutputTimeUnit(TimeUnit.NANOSECONDS)
@Warmup(iterations = 3, time = 200, timeUnit = TimeUnit.MILLISECONDS)
@Measurement(iterations = 5, time = 200, timeUnit = TimeUnit.MILLISECONDS)
@Fork(1)
public class CompletedLessonsBenchmark {

    @Param({"10", "10000"})
    int completed;

    List<Long> completedList;
    Set<Long> completedSet;
    Long notCompleted;   // a lesson the learner has not done: the list must look at every element

    @Setup
    public void fill() {
        completedList = new ArrayList<>();
        for (long id = 0; id < completed; id++) completedList.add(id);
        completedSet = new HashSet<>(completedList);
        notCompleted = (long) completed;
    }

    @Benchmark
    public boolean listContains() {
        return completedList.contains(notCompleted);
    }

    @Benchmark
    public boolean setContains() {
        return completedSet.contains(notCompleted);
    }
}
```

`src/main/java/learn/DeadCodeBenchmark.java`:

```java
package learn;

import org.openjdk.jmh.annotations.*;
import org.openjdk.jmh.infra.Blackhole;

import java.util.concurrent.TimeUnit;

/** The same calculation, measured three ways. The first may not measure it at all. */
@State(Scope.Thread)
@BenchmarkMode(Mode.AverageTime)
@OutputTimeUnit(TimeUnit.NANOSECONDS)
@Warmup(iterations = 3, time = 200, timeUnit = TimeUnit.MILLISECONDS)
@Measurement(iterations = 5, time = 200, timeUnit = TimeUnit.MILLISECONDS)
@Fork(1)
public class DeadCodeBenchmark {

    double minutes = 42.5;   // a field, not a constant, so the JIT cannot fold the calculation away

    @Benchmark
    public void resultDiscarded() {
        Math.log(minutes);   // the result is unused, so the JIT may remove the call
    }

    @Benchmark
    public double resultReturned() {
        return Math.log(minutes);   // JMH consumes what a benchmark returns
    }

    @Benchmark
    public void resultToBlackhole(Blackhole bh) {
        bh.consume(Math.log(minutes));   // for several results, or results inside a loop
    }
}
```

Build, write the class path to `cp.txt`, and run every benchmark (on Windows, use `;` in place of `:` in the class
path):

```bash
mvn -q compile dependency:build-classpath -Dmdep.outputFile=cp.txt
java -cp "target/classes:$(cat cp.txt)" org.openjdk.jmh.Main
```

The run takes about 15 seconds. It prints each fork and iteration, then this summary (JDK 25.0.5.1, on a laptop;
your numbers will differ):

```text
Benchmark                               (completed)  Mode  Cnt     Score      Error  Units
CompletedLessonsBenchmark.listContains           10  avgt    5    10.750 ±    2.490  ns/op
CompletedLessonsBenchmark.listContains        10000  avgt    5  7523.160 ± 1211.651  ns/op
CompletedLessonsBenchmark.setContains            10  avgt    5     2.287 ±    0.979  ns/op
CompletedLessonsBenchmark.setContains         10000  avgt    5     2.111 ±    0.327  ns/op
DeadCodeBenchmark.resultDiscarded               N/A  avgt    5     0.411 ±    0.114  ns/op
DeadCodeBenchmark.resultReturned                N/A  avgt    5     7.220 ±    2.201  ns/op
DeadCodeBenchmark.resultToBlackhole             N/A  avgt    5     7.012 ±    0.956  ns/op
```

How to read it:
- `Score` is the average time per call over the 5 measurement iterations (`Cnt`). `Error` is half the width of a
  99.9% confidence interval; the detailed part of the output prints it as `±(99.9%)` and says it assumes a normal
  distribution.
- `listContains` grows with the list, from about 11 ns to about 7,500 ns, because a miss compares every element.
  `setContains` stays at about 2 ns for both sizes. That is O(n) against O(1), measured.
- `resultDiscarded` took 0.4 ns, far too little for a logarithm: the JIT removed the call. Returning the result and
  passing it to a `Blackhole` both measured about 7 ns.

The same classes built with `-Dmaven.compiler.release=21` and run on JDK 21.0.13 gave `resultDiscarded` 7.389 ns,
the same as the other two, in two separate runs. Whether dead code is removed depends on the JIT, so write every
benchmark as if it will be.

## Practice and self-review
- Add a third benchmark, `sortedArraySearch`, that uses `Arrays.binarySearch` on a sorted `long[]` of the same IDs.
  Predict where it falls between the list and the set for both sizes, then run it.
- Run `java -cp ... org.openjdk.jmh.Main CompletedLessons -p completed=10,1000,100000`. The pattern selects the
  benchmarks and `-p` overrides the parameter. Does the list grow linearly?
- Change `@Fork(1)` to `@Fork(3)` and compare the error bars. What did the extra JVMs tell you?
- Replace `annotationProcessorPaths` with a `jmh-generator-annprocess` dependency in `provided` scope, and build
  again on JDK 25. Explain why `target/classes/META-INF` is missing, then fix it with `-proc:full` in the
  compiler plugin's `compilerArgs`.
- A teammate's benchmark reports 0.3 ns for parsing a date. List what you would check before believing it.

## References
- [JMH on GitHub: README and how to run benchmarks](https://github.com/openjdk/jmh)
- [JMH sample: dead-code elimination](https://github.com/openjdk/jmh/blob/master/jmh-samples/src/main/java/org/openjdk/jmh/samples/JMHSample_08_DeadCode.java)
- [JMH sample: Blackholes](https://github.com/openjdk/jmh/blob/master/jmh-samples/src/main/java/org/openjdk/jmh/samples/JMHSample_09_Blackholes.java)
- [JMH sample: state scopes](https://github.com/openjdk/jmh/blob/master/jmh-samples/src/main/java/org/openjdk/jmh/samples/JMHSample_03_States.java)
- [JMH sample: forking](https://github.com/openjdk/jmh/blob/master/jmh-samples/src/main/java/org/openjdk/jmh/samples/JMHSample_12_Forking.java)
- [JMH sample: parameters](https://github.com/openjdk/jmh/blob/master/jmh-samples/src/main/java/org/openjdk/jmh/samples/JMHSample_27_Params.java)
- [The javac command, JDK 25: -proc and annotation processing](https://docs.oracle.com/en/java/javase/25/docs/specs/man/javac.html)
- [Maven compiler plugin: annotationProcessorPaths](https://maven.apache.org/plugins/maven-compiler-plugin/compile-mojo.html)
- [jmh-core versions on Maven Central](https://repo1.maven.org/maven2/org/openjdk/jmh/jmh-core/)
