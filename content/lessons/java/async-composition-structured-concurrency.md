**Baseline:** Java 21 for `CompletableFuture` (stable API, no preview features). Structured concurrency status as of
December 2026: still a preview API, seventh preview in JDK 27 (JEP 533); scoped values final since JDK 25 (JEP 506).
**Prerequisites:** "Threads, lifecycle and the Java Memory Model" and "Atomics, concurrent collections and
coordination" in this topic.

## What you will learn
- Run independent remote calls in parallel and combine them with `CompletableFuture`.
- Choose between `thenApply`, `thenCompose` and `thenCombine`, and know which thread runs each stage.
- Decide, per dependency, whether a failure is recovered, transformed or propagated.
- Use timeouts knowing what they do not do: stop the work.
- Explain what structured concurrency adds, and where its API stands today.

## Composing results
`CompletableFuture.supplyAsync(task, executor)` starts `task` on `executor` and returns a future that completes
with its result. Stages then describe what happens next, without blocking a thread to wait:

| Method | Use it when | Shape |
|---|---|---|
| `thenApply(fn)` | Transform a result | `T -> U` |
| `thenCompose(fn)` | The next step is itself asynchronous and needs this result | `T -> CompletableFuture<U>` |
| `thenCombine(other, fn)` | Two independent results are both needed | `(T, U) -> V` |
| `allOf(...)`, `anyOf(...)` | Wait for many, or the first of many | |

`thenCompose` is to `thenApply` what `flatMap` is to `map`: with `thenApply`, an asynchronous step would give a
`CompletableFuture<CompletableFuture<U>>`.

## Which thread runs a stage
A stage without the `Async` suffix runs on whichever thread completes the previous stage, or on the calling thread
if that stage is already complete: you do not control which. `thenApplyAsync(fn, executor)` runs on the executor
you pass. The `Async` methods without an executor, and `supplyAsync(task)`, use `ForkJoinPool.commonPool()`, which
is shared by the whole JVM (parallel streams use it too) and sized to the CPU count. Blocking calls there starve
everyone else. For remote calls, pass an executor you size and name; in Java 21 a virtual-thread executor
(`Executors.newVirtualThreadPerTaskExecutor()`) is a good default for blocking I/O.

## Failure: recover, transform or propagate
A failed stage skips the normal stages after it, until one that handles failure:

- `exceptionally(fn)` recovers: it turns a failure into a value. Use it only where a default is genuinely safe:
  missing notification preferences can default to "no email"; a failed permission check must never default to
  "allowed".
- `handle((value, error) -> ...)` sees both outcomes and produces a new value: for example, a status message.
- `whenComplete((value, error) -> ...)` observes (logging, metrics) and passes the original outcome on.

The exception a handler receives may be wrapped in a `CompletionException`; use `getCause()` for the original.
`join()` throws `CompletionException` and `get()` throws the checked `ExecutionException`, both wrapping the
original failure.

## Timeouts do not cancel the work
`orTimeout(t, unit)` completes the future with a `TimeoutException` after `t`; `completeOnTimeout(value, t, unit)`
completes it with a default instead. Neither stops the task that was computing the result: it keeps running and
holding its thread, and its result is ignored. `cancel(true)` does not interrupt it either. If the work must stop,
the task itself must support it: a client-side timeout on the HTTP or database call, or a check of a cancellation
flag.

## Structured concurrency
With plain futures, nothing ties a subtask to the request that started it. If one call fails, the others keep
running; if the request is abandoned, its subtasks leak. Structured concurrency makes subtasks children of a scope
in a block of code: the block cannot exit until every child has finished, a failure cancels the siblings, and
cancelling the owner cancels the children. Thread dumps show the parent-child tree.

It is still a preview API, and its shape has changed in nearly every release since Java 21: JDK 25 replaced the
constructors with `StructuredTaskScope.open(...)` factory methods, and JDK 27 made `join()` throw
`ExecutionException`, with the failed subtask's exception as its cause. JEP 543, integrated for JDK 28 (due in
March 2027), makes this JDK 27 shape final without further change. In JDK 27 (`--enable-preview`), the shape is:

```text
try (var scope = StructuredTaskScope.open()) {      // default policy: fail if any subtask fails
    Subtask<Account> account = scope.fork(() -> findAccount(id));
    Subtask<Prefs> prefs = scope.fork(() -> findPrefs(id));
    scope.join();                                    // throws ExecutionException if a subtask failed
    return render(account.get(), prefs.get());
}                                                    // closing the scope cancels anything still running
```

Other policies come from `Joiner` factories, such as `anySuccessfulOrThrow()` for "first redundant service to
answer wins". Learn the lifecycle rules; check the JEP of your JDK before writing the code. Scoped values, the
companion feature for passing request context to child threads without `ThreadLocal`, are final since JDK 25.

## Worked example
A profile page needs an account and notification preferences, fetched in parallel. Save as `AsyncDemo.java` and
run it with `java AsyncDemo.java`:

```java
import java.util.List;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CompletionException;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;

public class AsyncDemo {
    record Account(String id, String name) {}
    record Prefs(boolean email) {}

    // Stand-ins for remote calls: each blocks for a while, and some fail.
    static Account findAccount(String id) {
        pause(30);
        if (id.equals("u9")) throw new IllegalArgumentException("no account " + id);
        return new Account(id, id.equals("u1") ? "Asha" : "Ravi");
    }
    static Prefs findPrefs(String id) {
        pause(30);
        if (id.equals("u2")) throw new IllegalStateException("preferences service down");
        return new Prefs(true);
    }
    static List<String> findLoans(Account a) {
        pause(30);
        return a.name().equals("Asha") ? List.of("Effective Java", "Kafka in Action") : List.of();
    }

    // Two independent lookups in parallel; preferences are optional, the account is not.
    static CompletableFuture<String> greeting(String id, ExecutorService io) {
        CompletableFuture<Account> account = CompletableFuture.supplyAsync(() -> findAccount(id), io);
        CompletableFuture<Prefs> prefs = CompletableFuture.supplyAsync(() -> findPrefs(id), io)
                .exceptionally(e -> new Prefs(false));          // recover: a safe default
        return account.thenCombine(prefs, (a, p) -> a.name() + (p.email() ? " gets email" : " gets no email"));
    }

    public static void main(String[] args) throws Exception {
        AtomicInteger n = new AtomicInteger();
        // Blocking calls belong on an executor you size and name, not on the common ForkJoinPool.
        try (ExecutorService io = Executors.newFixedThreadPool(4, r -> new Thread(r, "io-" + n.incrementAndGet()))) {
            System.out.println(greeting("u1", io).join());
            System.out.println(greeting("u2", io).join());
            try {
                greeting("u9", io).join();
            } catch (CompletionException e) {                    // join() wraps the failure
                System.out.println("u9 failed: " + e.getCause());
            }

            // thenCompose: the second call needs the first result.
            List<String> loans = CompletableFuture.supplyAsync(() -> findAccount("u1"), io)
                    .thenCompose(a -> CompletableFuture.supplyAsync(() -> findLoans(a), io))
                    .join();
            System.out.println("u1 loans: " + loans);

            // handle sees both outcomes and turns them into one value.
            String status = CompletableFuture.supplyAsync(() -> findAccount("u9"), io)
                    .handle((a, e) -> e == null ? "found " + a.name() : "lookup failed: " + e.getCause().getMessage())
                    .join();
            System.out.println(status);

            // Async stages with an executor run on that executor.
            String where = CompletableFuture.supplyAsync(() -> "x", io)
                    .thenApplyAsync(x -> Thread.currentThread().getName().startsWith("io-") ? "on io pool" : "elsewhere", io)
                    .join();
            System.out.println("thenApplyAsync ran " + where);

            // A timeout completes the future, but does not stop the work behind it.
            CountDownLatch slowDone = new CountDownLatch(1);
            CompletableFuture<String> slow = CompletableFuture.supplyAsync(() -> {
                pause(400);
                slowDone.countDown();
                return "late";
            }, io);
            try {
                slow.orTimeout(50, TimeUnit.MILLISECONDS).join();
            } catch (CompletionException e) {
                System.out.println("orTimeout: " + e.getCause().getClass().getSimpleName());
            }
            System.out.println("slow task still ran to the end: " + slowDone.await(5, TimeUnit.SECONDS));

            String withDefault = CompletableFuture.supplyAsync(() -> { pause(400); return "late"; }, io)
                    .completeOnTimeout("cached", 50, TimeUnit.MILLISECONDS)
                    .join();
            System.out.println("completeOnTimeout: " + withDefault);
        }
    }

    static void pause(long ms) {
        try {
            Thread.sleep(ms);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new CompletionException(e);
        }
    }
}
```

Expected output:

```text
Asha gets email
Ravi gets no email
u9 failed: java.lang.IllegalArgumentException: no account u9
u1 loans: [Effective Java, Kafka in Action]
lookup failed: no account u9
thenApplyAsync ran on io pool
orTimeout: TimeoutException
slow task still ran to the end: true
completeOnTimeout: cached
```

For `u2` the preferences call fails, and `exceptionally` turns that into "no email". For `u9` the account call
fails; nothing recovers it, so `thenCombine` never runs and `join()` throws a `CompletionException` with the
original exception as its cause. `thenCompose` chains the loans call onto the account result without nesting
futures. After `orTimeout` fires, the slow task still runs to the end on its `io` thread: the timeout only
completed the future.

## Practice and self-review
- Give `findAccount` a 200 ms delay for `u1` and time `greeting("u1", io)`. Is it about 200 ms or 230 ms?
  Why not 230?
- Change `greeting` so that a preferences failure is logged with `whenComplete` and still defaults. Where must
  `whenComplete` go in the chain?
- Replace `io` with `supplyAsync(task)` (no executor) and run 100 greetings at once. What limits the
  throughput, and who else shares that pool?
- Make the slow task stop when its caller gives up: pass it a flag or use a timeout on the call itself, and show
  that `slowDone` is no longer counted down.
- In one paragraph, explain what a `StructuredTaskScope` would do for `u9` that `thenCombine` does not: what
  happens to the preferences call?

## References
- [CompletableFuture and execution policies](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/package-summary.html)
- [Java 21 virtual-thread guide](https://docs.oracle.com/en/java/javase/21/core/virtual-threads.html)
- [CompletableFuture (Java 21 API)](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/CompletableFuture.html)
- [JEP 533: Structured Concurrency (Seventh Preview)](https://openjdk.org/jeps/533)
- [JEP 506: Scoped Values](https://openjdk.org/jeps/506)
