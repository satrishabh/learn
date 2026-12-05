**Baseline:** Java 21. **Prerequisites:** "Core Java: from source code to a tested module", "Classes, interfaces
and records" and "Concurrency and virtual threads".

## What you will learn
You will design the library's loan service: a domain boundary that protects its rules, a small generic
repository interface, and a sealed result type. Then you will run it from many threads at once, find the
operation that must be atomic, and handle a task's failure, timeout and cancellation through its `Future`.

## Boundaries that protect the rules
The rule "a copy has at most one borrower" must hold however the code is called. Put it where the state lives:

- **Encapsulation:** the loan data is private to the repository, and callers change it only through methods
  that keep the rule.
- **Interfaces describe capabilities.** The service depends on `CopyRepository`, not on `InMemoryCopies`.
  Tests use the in-memory version, and production can swap in a JDBC one without changing the service. That is
  **polymorphism**: the caller doesn't choose, or know, the concrete class.
- **Prefer small abstractions to deep hierarchies.** A `Repository` interface plus one `CopyRepository` beats
  `AbstractBaseEntityRepository` three levels deep. Inheritance couples every subclass to its parent's internals.
- **Model outcomes as types.** A **sealed** `LoanResult` with two records, `Granted` and `Refused`, makes a
  `switch` cover every case, and the compiler flags the switch if someone adds a third. Records are only
  shallowly immutable, so copy any mutable list they hold.

**Reflection** reads and calls members by name at run time. Frameworks such as Spring and Hibernate rely on it,
but in your own code it bypasses the compiler's checks and your access rules, so treat it as a last resort.

## Generics: say what an API reads and writes
`interface Repository<T, ID>` lets one contract serve copies, members and loans, with types checked at compile
time. Wildcards make an API more flexible:

- A parameter the method **reads** `T`s from is a producer: `List<? extends T>`.
- A parameter the method **gives** `T`s to is a consumer: `Predicate<? super T>`, so a `Predicate<Object>` also
  works as a filter for copies.

The memory aid is **PECS**: producer `extends`, consumer `super`. Bounds such as `<T extends Comparable<? super T>>`
say what a type must be able to do. Generic types are **erased** at run time: `new T()` doesn't compile,
and a `List<String>` and a `List<Integer>` have the same class.

## Concurrent work: Callable, Future and a synchronisation policy
A `Callable<V>` is work that returns a value or throws. `executor.submit` returns a `Future<V>`, the outcome to come:

- **Failure:** `get()` throws `ExecutionException`. The task's own exception is its `getCause()`.
- **Timeout:** `get(100, MILLISECONDS)` throws `TimeoutException`. That only stops the caller waiting; the task
  keeps running.
- **Cancellation:** `cancel(true)` interrupts the task. It stops only if the task reacts to interruption, as
  `Thread.sleep` and most blocking I/O do.
- **Shutdown:** closing the executor in try-with-resources waits for every task. A stuck task holds up the close.
  One Java 21 exception: `newVirtualThreadPerTaskExecutor()` stops waiting for a task as soon as it is
  cancelled, so a cancelled task that ignores interruption keeps running after `close()` returns, and can still
  change shared state later. Java 25 fixed this (JDK-8347039); a fixed thread pool always waits.

When threads share mutable state, write down the **synchronisation policy**: which lock guards which data. Then
look at the workflow, not just each method. "Is the copy on loan? If not, record the loan" is two calls. Each
one can be thread-safe, and two borrowers can still both pass the check before either records. This is a
**check-then-act** race. The fix is to make the whole check-and-record one operation under one lock, here
`tryRecordLoan`. The next lessons do the same with `ConcurrentHashMap` and with a conditional SQL `UPDATE`.

## Worked example
Save as `LoanDemo.java`. The `gap` in `borrowUnsafe` forces the unlucky timing that production hits only
occasionally, so the race shows up on every run.

```java
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.Callable;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
import java.util.function.Predicate;

public class LoanDemo {
    record Copy(String id, String title) {}

    sealed interface LoanResult permits Granted, Refused {}
    record Granted(String copyId, String member) implements LoanResult {}
    record Refused(String copyId, String member, String reason) implements LoanResult {}

    /** Any repository can find by ID and filter. */
    interface Repository<T, ID> {
        Optional<T> findById(ID id);
        List<T> findMatching(Predicate<? super T> filter);   // a Predicate<Object> is accepted too
    }

    interface CopyRepository extends Repository<Copy, String> {
        boolean isOnLoan(String copyId);
        void recordLoan(String copyId, String member);
        /** Check and record as one atomic step; false if the copy is already on loan. */
        boolean tryRecordLoan(String copyId, String member);
    }

    /** Policy: every access to the two maps holds this object's lock. */
    static final class InMemoryCopies implements CopyRepository {
        private final Map<String, Copy> copies = new HashMap<>();
        private final Map<String, String> borrowerByCopy = new HashMap<>();

        InMemoryCopies(List<Copy> initial) {
            initial.forEach(c -> copies.put(c.id(), c));
        }

        public synchronized Optional<Copy> findById(String id) { return Optional.ofNullable(copies.get(id)); }

        public synchronized List<Copy> findMatching(Predicate<? super Copy> filter) {
            return copies.values().stream().filter(filter).sorted((a, b) -> a.id().compareTo(b.id())).toList();
        }

        public synchronized boolean isOnLoan(String copyId) { return borrowerByCopy.containsKey(copyId); }

        public synchronized void recordLoan(String copyId, String member) { borrowerByCopy.put(copyId, member); }

        public synchronized boolean tryRecordLoan(String copyId, String member) {
            if (borrowerByCopy.containsKey(copyId)) return false;
            borrowerByCopy.put(copyId, member);
            return true;
        }
    }

    /** Two thread-safe calls are still a race: both callers can pass the check. */
    static LoanResult borrowUnsafe(CopyRepository repo, String copyId, String member, Runnable gap) {
        if (repo.isOnLoan(copyId)) return new Refused(copyId, member, "already on loan");
        gap.run();                                   // the demo widens a gap that real timing sometimes opens
        repo.recordLoan(copyId, member);
        return new Granted(copyId, member);
    }

    /** The service calls the one atomic operation. */
    static LoanResult borrow(CopyRepository repo, String copyId, String member) {
        if (repo.findById(copyId).isEmpty()) return new Refused(copyId, member, "no such copy");
        return repo.tryRecordLoan(copyId, member)
                ? new Granted(copyId, member)
                : new Refused(copyId, member, "already on loan");
    }

    static String describe(LoanResult result) {
        return switch (result) {                     // sealed: no default needed
            case Granted g -> "granted " + g.copyId() + " to " + g.member();
            case Refused r -> "refused " + r.member() + " (" + r.reason() + ")";
        };
    }

    static long granted(List<Future<LoanResult>> futures) throws Exception {
        long count = 0;
        for (Future<LoanResult> f : futures) if (f.get() instanceof Granted) count++;
        return count;
    }

    public static void main(String[] args) throws Exception {
        List<Copy> stock = List.of(new Copy("c1", "Effective Java"), new Copy("c2", "Java Concurrency in Practice"));
        Predicate<Object> anything = o -> true;
        System.out.println("copies: " + new InMemoryCopies(stock).findMatching(anything));

        // 1. Unsafe workflow: both members pass the check before either records the loan.
        var repo = new InMemoryCopies(stock);
        var bothChecked = new CyclicBarrier(2);
        Runnable gap = () -> {
            try { bothChecked.await(); } catch (Exception e) { throw new IllegalStateException(e); }
        };
        try (ExecutorService executor = Executors.newVirtualThreadPerTaskExecutor()) {
            List<Future<LoanResult>> results = new ArrayList<>();
            for (String member : List.of("asha", "ravi")) {
                results.add(executor.submit(() -> borrowUnsafe(repo, "c1", member, gap)));
            }
            System.out.println("unsafe: " + granted(results) + " of 2 members granted c1");
        }

        // 2. Safe workflow: 100 members at once, one atomic operation.
        var safeRepo = new InMemoryCopies(stock);
        try (ExecutorService executor = Executors.newVirtualThreadPerTaskExecutor()) {
            List<Future<LoanResult>> results = new ArrayList<>();
            for (int i = 0; i < 100; i++) {
                String member = "member-" + i;
                results.add(executor.submit(() -> borrow(safeRepo, "c1", member)));
            }
            System.out.println("safe: " + granted(results) + " of 100 members granted c1");
        }
        System.out.println(describe(borrow(safeRepo, "c1", "meera")));
        System.out.println(describe(borrow(safeRepo, "c9", "meera")));

        // 3. Futures: a failure, then a timeout followed by cancellation.
        try (ExecutorService executor = Executors.newVirtualThreadPerTaskExecutor()) {
            Callable<LoanResult> failing = () -> { throw new IllegalStateException("repository offline"); };
            try {
                executor.submit(failing).get();
            } catch (ExecutionException e) {
                System.out.println("failed: " + e.getCause());
            }

            Future<LoanResult> slow = executor.submit(() -> {
                Thread.sleep(5_000);                 // stands in for a stuck remote call
                return borrow(safeRepo, "c2", "kiran");
            });
            try {
                slow.get(100, TimeUnit.MILLISECONDS);
            } catch (TimeoutException e) {
                System.out.println("timed out; cancelled: " + slow.cancel(true));  // interrupts the sleep
            }
        }
        System.out.println(describe(borrow(safeRepo, "c2", "kiran")));
    }
}
```

Compile with `javac --release 21 LoanDemo.java`, then run `java LoanDemo`. Expected output:

```text
copies: [Copy[id=c1, title=Effective Java], Copy[id=c2, title=Java Concurrency in Practice]]
unsafe: 2 of 2 members granted c1
safe: 1 of 100 members granted c1
refused meera (already on loan)
refused meera (no such copy)
failed: java.lang.IllegalStateException: repository offline
timed out; cancelled: true
granted c2 to kiran
```

Every repository method is `synchronized`, yet the unsafe workflow told two members they had the same copy, and
the second `recordLoan` silently replaced the first borrower. With one atomic operation, exactly one of 100
members won. The last line shows that the cancelled task never reached `borrow`: the interrupt ended its sleep,
so `c2` was still free, and the program finished without waiting five seconds.

## Practice and self-review
- Remove the `gap.run()` line and run the program ten times. How often does the unsafe workflow go wrong now?
  Why is "it passed on my machine" no proof for concurrent code?
- Replace `Thread.sleep(5_000)` with a busy loop that ignores interruption. What happens to `cancel(true)` and to
  the closing of the executor? Print the time the try-with-resources block takes, run it on Java 21 and on
  Java 25, and explain the difference.
- Add a `returnCopy(copyId, member)` operation that succeeds only for the current borrower. Which lock must it
  hold, and why?
- Add a third `LoanResult`, `Waitlisted`. Which line fails to compile, and why is that helpful?
- Write a `copyAll(List<? extends Copy> from, List<? super Copy> to)` method. Which calls compile with a
  `List<Object>` target, and which don't?

## References
- [Generics: wildcards (dev.java)](https://dev.java/learn/generics/wildcards/)
- [Sealed classes and interfaces (Java 21 language guide)](https://docs.oracle.com/en/java/javase/21/language/sealed-classes-and-interfaces.html)
- [`Future` (Java 21 API)](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/Future.html)
- [Synchronization (The Java Tutorials)](https://docs.oracle.com/javase/tutorial/essential/concurrency/sync.html)
