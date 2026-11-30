**Baseline:** Java 21, no preview features unless explicitly stated. **Prerequisites:** Java basics, collections, exceptions, and basic OOP.

## What you will learn
Distinguish concurrent work from parallel execution and reason about shared memory.

A platform thread is backed by an operating-system thread. Calling `start()` schedules a new thread; directly calling `run()` is an ordinary method call. Thread states include NEW, RUNNABLE, BLOCKED, WAITING, TIMED_WAITING, and TERMINATED. RUNNABLE does not prove that a thread is currently on a CPU.

Three separate questions matter: **atomicity** (can an operation be interleaved?), **visibility** (when can another thread observe a write?), and **ordering** (which observations are guaranteed?). `count++` is a read-modify-write operation, so it needs coordination when shared.

A volatile write happens-before a subsequent read of that field. This is useful for a stop flag, but does not make an increment atomic. Releasing and acquiring the same monitor establishes visibility; thread start and successful join also provide ordering guarantees. Prefer immutable data and confinement when sharing is unnecessary.

## Practice
Write two workers that increment a shared counter 10,000 times each. Compare an unsafe integer, an AtomicInteger, and a synchronized counter. Join both workers before reading the result.

## Expected result and self-review
The coordinated versions must produce 20,000. The unsafe version might produce 20,000 too; one successful run does not prove safety. Explain why sleeping does not establish a happens-before relationship and why volatile alone does not fix the increment.

## References
- [Concurrency API and memory consistency](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/package-summary.html)