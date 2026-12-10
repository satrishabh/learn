**Baseline:** Java 25 for scoped values (final in 25, JEP 506); the worked example needs 25, because on 21 `ScopedValue` is a preview API. Structured concurrency is a preview API in 25, 26 and 27 and is planned to become final in JDK 28 (JEP 543); its code here was run on JDK 25 and 27 with `--enable-preview` and on a JDK 28 early-access build without it. **Prerequisites:** lesson "CompletableFuture and structured concurrency boundaries" in this topic.

## What you will learn

- How a scoped value passes request context (who the learner is) down a call chain without a parameter.
- Why scoped values replace most uses of `ThreadLocal`, and what a `ThreadLocal` leaks on a pooled thread.
- How a `StructuredTaskScope` runs subtasks that start, fail and end together.
- How to write preview code that survives the API changes between releases.

Both features target the same job: a request handler on a virtual thread that needs some context (learner, tenant,
trace id) and fans out into a few parallel calls. Frameworks did this with `ThreadLocal` and unmanaged executors.
Interviewers ask about both, because they show whether you understand thread lifetimes.

## Scoped values

A `ScopedValue` is a key, usually a `static final` field. `ScopedValue.where(KEY, value)` binds it, and `run` or `call`
executes code in which `KEY.get()` returns the value, on this thread and in every method it calls. From the worked
example:

```java
static final ScopedValue<String> LEARNER = ScopedValue.newInstance();

String page = ScopedValue.where(LEARNER, "asha").call(LearnerContext::handleRequest);
```

The binding has a clear lifetime: it exists while `call` runs and disappears when it returns. There is no `set`
method. A method that needs a different value for its own callees binds again, and when that nested call returns
the outer value is back. Outside any binding, `isBound()` is false, `orElse(other)` returns `other`, and `get()` throws
`NoSuchElementException`.

## What ThreadLocal gets wrong

JEP 506 lists three problems with `ThreadLocal`. Every thread-local is mutable through `set`. Its value lives as long
as the thread, unless someone calls `remove`. And child threads that inherit thread-locals copy them, which is
expensive with many threads.

The lifetime problem is the one that bites in production. On a pooled thread, the next task sees what the last one
left behind. Line 6 of the worked example shows a learner's id leaking into an unrelated task. A scoped value cannot
leak this way: the binding ends when `run` or `call` returns.

Scoped values are not inherited by tasks you hand to an ordinary executor (line 5 of the worked example). They are
inherited by subtasks forked in a `StructuredTaskScope`, which is the next section.

## Structured concurrency (preview)

`CompletableFuture` and plain executors let a subtask outlive the request that started it. If one call fails, the
others keep running unless you cancel them yourself. A `StructuredTaskScope` ties subtasks to a block of code: they are
forked inside a try-with-resources block, joined as a unit, and the block does not end until they have ended.

```mermaid
sequenceDiagram
    participant Owner as Request thread (scope owner)
    participant P as Subtask: progress
    participant R as Subtask: recommendation
    Owner->>P: fork
    Owner->>R: fork
    Owner->>Owner: join() waits
    R-->>Owner: fails after 50 ms
    Owner->>P: cancel (interrupt)
    P-->>Owner: ends, InterruptedException
    Owner->>Owner: join() throws ExecutionException
    Owner->>Owner: close() at the end of try
```

`Dashboard.java` loads a learner's progress (300 ms) and a recommendation (50 ms) in parallel. The first call
succeeds; in the second, the recommendation fails:

```java
import java.time.Duration;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.StructuredTaskScope;
import java.util.concurrent.StructuredTaskScope.Subtask;
import java.util.concurrent.atomic.AtomicBoolean;

public class Dashboard {
    static final ScopedValue<String> LEARNER = ScopedValue.newInstance();
    static final AtomicBoolean progressCancelled = new AtomicBoolean();

    record Page(String progress, String next) {}

    static String progress() throws InterruptedException {
        try {
            Thread.sleep(Duration.ofMillis(300));
            return "7 of 12 lessons for " + LEARNER.get();     // inherited from the owner
        } catch (InterruptedException e) {
            progressCancelled.set(true);
            throw e;
        }
    }

    static String recommendation(boolean fail) throws InterruptedException {
        Thread.sleep(Duration.ofMillis(50));
        if (fail) throw new IllegalStateException("recommendation service down");
        return "next: Locks and conditions";
    }

    static Page load(boolean fail) throws ExecutionException, InterruptedException {
        try (var scope = StructuredTaskScope.open()) {
            Subtask<String> progress = scope.fork(Dashboard::progress);
            Subtask<String> next = scope.fork(() -> recommendation(fail));
            scope.join();                                     // waits for both, or the first failure
            return new Page(progress.get(), next.get());
        }
    }

    public static void main(String[] args) throws Exception {
        System.out.println("1 " + ScopedValue.where(LEARNER, "asha").call(() -> load(false)));
        long start = System.nanoTime();
        try {
            ScopedValue.where(LEARNER, "asha").call(() -> load(true));
        } catch (ExecutionException e) {
            long ms = Duration.ofNanos(System.nanoTime() - start).toMillis();
            System.out.println("2 " + e.getClass().getSimpleName() + " caused by " + e.getCause().getMessage());
            System.out.println("3 progress subtask cancelled: " + progressCancelled.get() + ", under 300 ms: " + (ms < 300));
        }
    }
}
```

On JDK 27 (`javac --release 27 --enable-preview`, then `java --enable-preview`):

```text
1 Page[progress=7 of 12 lessons for asha, next=next: Locks and conditions]
2 ExecutionException caused by recommendation service down
3 progress subtask cancelled: true, under 300 ms: true
```

The forked `progress` subtask read `LEARNER` from the owner's binding. When the recommendation failed, the scope
cancelled the slower subtask by interrupting it, and the whole call ended in under 300 ms instead of waiting for it.

On the JDK 28 early-access build 28-ea+27, the same file compiles with plain `javac` and prints the same three lines,
because JEP 543 finalizes the JDK 27 API "without further change". Until 28 ships, that is a plan, not a release.

## The same code on JDK 25

The file also compiles on JDK 25 with `--enable-preview`, but it fails differently:

```text
1 Page[progress=7 of 12 lessons for asha, next=next: Locks and conditions]
Exception in thread "main" java.util.concurrent.StructuredTaskScope$FailedException: java.lang.IllegalStateException: recommendation service down
	at java.base/java.util.concurrent.StructuredTaskScopeImpl.join(StructuredTaskScopeImpl.java:258)
	at Dashboard.load(Dashboard.java:33)
	at Dashboard.lambda$main$1(Dashboard.java:42)
	at java.base/jdk.internal.vm.ScopedValueContainer.callWithoutScope(ScopedValueContainer.java:162)
	at java.base/jdk.internal.vm.ScopedValueContainer.call(ScopedValueContainer.java:147)
	at java.base/java.lang.ScopedValue$Carrier.call(ScopedValue.java:419)
```

(The first eight lines of the output.) In JDK 25, `join()` reports a failure with the unchecked
`StructuredTaskScope.FailedException`, so the `catch (ExecutionException e)` never runs. JEP 533 changed this in
JDK 27: the default `join()` throws `ExecutionException`, with the failed subtask's exception as its cause. This is
what "preview" means in practice: the code compiled, and the behaviour changed. Check the JEP for your exact JDK,
and keep preview code behind tests that exercise the failure path.

## Common mistakes

- Using a `ThreadLocal` on pooled threads without `remove()` in a `finally`, so one request's data reaches the next.
- Expecting a scoped value inside a task submitted to an `ExecutorService`: it is not bound there. Pass the value, or
  fork the task in a `StructuredTaskScope`.
- Calling `get()` in code that may run outside a binding. Use `isBound()` or `orElse(...)` where that is normal.
- Calling `Subtask.get()` before `join()`, or using a scope outside the try-with-resources block that opened it.
- Copying structured concurrency code from an article written for another JDK. The API changed in 21, 25, 26 and 27.
- Shipping preview features to production: every JDK upgrade forces a recompile, and the API may still change.

## Worked example

`LearnerContext.java` binds the learner for a request, reads it three calls deep, rebinds it for one nested call,
shows what happens outside a binding and in an executor task, and compares a `ThreadLocal` on a single pooled thread.
It needs Java 25 and no flags.

```java
import java.util.NoSuchElementException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

public class LearnerContext {
    // Bound once per request; read anywhere below without passing it as a parameter.
    static final ScopedValue<String> LEARNER = ScopedValue.newInstance();
    static final ThreadLocal<String> OLD_STYLE = new ThreadLocal<>();

    static String handleRequest() { return loadDashboard(); }
    static String loadDashboard() { return loadProgress(); }
    static String loadProgress() { return "progress for " + LEARNER.get(); }

    public static void main(String[] args) throws Exception {
        // 1. Bind for the duration of one call; three methods down still see it.
        String page = ScopedValue.where(LEARNER, "asha").call(LearnerContext::handleRequest);
        System.out.println("1 " + page);

        // 2. A nested binding hides the outer one, then the outer value comes back.
        ScopedValue.where(LEARNER, "asha").run(() -> {
            String inner = ScopedValue.where(LEARNER, "reviewer").call(LearnerContext::loadProgress);
            System.out.println("2 inner: " + inner + "; after: " + loadProgress());
        });

        // 3. Outside any binding.
        System.out.println("3 bound outside: " + LEARNER.isBound() + ", orElse: " + LEARNER.orElse("guest"));
        try {
            LEARNER.get();
        } catch (NoSuchElementException e) {
            System.out.println("4 get() outside a binding: " + e.getClass().getSimpleName());
        }

        // 5. A task handed to an ordinary executor does not inherit the binding.
        try (ExecutorService pool = Executors.newVirtualThreadPerTaskExecutor()) {
            ScopedValue.where(LEARNER, "asha").run(() -> {
                Future<Boolean> seen = pool.submit(LEARNER::isBound);
                try {
                    System.out.println("5 bound in an executor task: " + seen.get());
                } catch (Exception e) {
                    throw new IllegalStateException(e);
                }
            });
        }

        // 6. ThreadLocal on a pooled thread: a value set by one task leaks into the next.
        try (ExecutorService single = Executors.newSingleThreadExecutor()) {
            single.submit(() -> OLD_STYLE.set("asha")).get();          // forgot remove()
            String leaked = single.submit(OLD_STYLE::get).get();
            System.out.println("6 ThreadLocal seen by the next task: " + leaked);
        }
    }
}
```

Output on JDK 25:

```text
1 progress for asha
2 inner: progress for reviewer; after: progress for asha
3 bound outside: false, orElse: guest
4 get() outside a binding: NoSuchElementException
5 bound in an executor task: false
6 ThreadLocal seen by the next task: asha
```

Lines 1 and 2 are the everyday use: context without parameters, and a nested binding that restores the outer value.
Lines 3 and 4 are the three ways to read outside a binding. Line 5 is the boundary: the executor's thread has no
binding, so pass the value in, or use a `StructuredTaskScope`. Line 6 is the bug that scoped values remove: the
second task, which knows nothing about Asha, reads her id.

## Practice and self-review

1. Add `OLD_STYLE.remove()` in a `finally` block in the first task of line 6 and check that the second task reads
   `null`.
2. In `Dashboard.java`, make the progress call fail instead, and predict which subtask is cancelled and how long the
   call takes.
3. Bind `LEARNER` to `"reviewer"` inside one forked subtask only, and check that the other subtask still sees `"asha"`.
4. The Practice room exercise for this lesson replaces a request id passed through every method with a scoped value
   and prefixes each log line with it.

Self-review: explain the lifetime of a `ThreadLocal` value and of a scoped-value binding, and say which one can leak on
a pooled thread.

## References

- [JEP 506: Scoped Values](https://openjdk.org/jeps/506)
- [JEP 543: Structured Concurrency](https://openjdk.org/jeps/543)
- [JEP 533: Structured Concurrency (Seventh Preview)](https://openjdk.org/jeps/533)
- [JEP 505: Structured Concurrency (Fifth Preview)](https://openjdk.org/jeps/505)
- [ScopedValue (JDK 25 API)](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/lang/ScopedValue.html)
- [ThreadLocal (JDK 25 API)](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/lang/ThreadLocal.html)
- [StructuredTaskScope (JDK 27 API, preview)](https://docs.oracle.com/en/java/javase/27/docs/api/java.base/java/util/concurrent/StructuredTaskScope.html)
- [JDK 28 early-access builds](https://jdk.java.net/28/)
