**Baseline:** Java 21, no preview features unless explicitly stated. **Prerequisites:** Java basics, collections, exceptions, and basic OOP.

## What you will learn
Match the coordination tool to the invariant you need.

AtomicInteger supports atomic single-value updates. Compare-and-set retries are appropriate for short side-effect-free update logic; retrying an external payment would not be safe. LongAdder is useful for contended statistics, but its sum is not an atomic snapshot suitable for enforcing a balance limit.

ConcurrentHashMap makes individual supported operations thread-safe. Use putIfAbsent or compute for a per-key transition rather than a separate containsKey and put. A cross-key invariant still needs broader coordination. Keep compute functions short and avoid external side effects.

A bounded BlockingQueue connects producers and consumers and can apply backpressure. A Semaphore limits simultaneous access to a scarce resource. CountDownLatch is a one-shot gate; CyclicBarrier supports repeated rendezvous. Phaser supports changing participation. Pick these based on lifecycle rather than familiarity.

## Practice
Implement a bounded job queue with two producers and three consumers. Define an explicit termination protocol, propagate worker failures, and ensure shutdown cannot leave a producer blocked forever. Separately implement per-book reservation using an atomic map operation.

## Self-review
Verify no lost or duplicated job IDs, correct empty-queue behavior, and bounded queue size under a slow consumer. Explain why a concurrent collection cannot automatically make a whole business transaction atomic.

## References
- [Concurrency utilities](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/package-summary.html)