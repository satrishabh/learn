**Baseline:** Java 21, no preview features unless explicitly stated. **Prerequisites:** Java basics, collections, exceptions, and basic OOP.

## What you will learn
Choose a synchronization mechanism and make locking behavior explicit.

Use synchronized for straightforward mutual exclusion. ReentrantLock adds timed acquisition, interruptible acquisition, and multiple Condition queues. Always unlock in finally, and only unlock after successful acquisition.

ReadWriteLock separates readers from exclusive writers; measure whether it helps your workload. StampedLock supports optimistic reads, but requires stamp validation and is not reentrant. Avoid upgrading a read lock to a write lock without a documented protocol.

A deadlock can occur when tasks acquire the same locks in opposite orders. Establish one global order, keep critical sections short, and avoid calling unknown code while holding a lock. Fairness can reduce throughput and does not guarantee operating-system scheduling fairness.

## Worked example
Save as LockDemo.java.

```java
import java.util.concurrent.locks.ReentrantLock;

public class LockDemo {
    private final ReentrantLock lock = new ReentrantLock();
    private int balance = 100;

    boolean withdraw(int amount) {
        if (amount <= 0) throw new IllegalArgumentException("amount");
        lock.lock();
        try {
            if (balance < amount) return false;
            balance -= amount;
            return true;
        } finally {
            lock.unlock();
        }
    }

    public static void main(String[] args) {
        var account = new LockDemo();
        System.out.println(account.withdraw(80));
        System.out.println(account.withdraw(80));
    }
}
```

Compile with `javac --release 21 LockDemo.java`; run `java LockDemo`. Expected output: true, then false on separate lines.

## Practice and self-review
Run simultaneous withdrawals and verify that successes never exceed available funds. Extend to transfers using a stable account-ID lock order. For a Condition, wait in a while loop that rechecks the predicate: wakeups do not prove that the desired state holds. Explain why calling await or signal requires holding its associated lock.

## References
- [Locking API](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/locks/package-summary.html)