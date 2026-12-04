**Baseline:** Java 21. **Prerequisites:** `try`/`catch` basics.

Exception questions test whether you write code that fails clearly and cleans up after itself.

## The hierarchy

```text
Throwable
├── Error                 serious JVM problems: OutOfMemoryError, StackOverflowError. Don't catch these.
└── Exception             checked: the compiler makes callers handle or declare them (IOException, SQLException)
    └── RuntimeException  unchecked: usually programming errors (NullPointerException, IllegalArgumentException)
```

**Checked or unchecked?** Use a checked exception when a caller can reasonably recover, and you want the compiler
to force them to think about it. Use an unchecked exception for a broken precondition or a bug. Many modern
libraries (and Spring) prefer unchecked exceptions, because checked exceptions do not work well with lambdas and
tend to be caught and ignored.

## Handling rules interviewers look for

- **Catch the narrowest type you can handle.** A more specific `catch` must come before a more general one, or
  the code doesn't compile.
- **Never swallow an exception.** An empty `catch` hides failures. At minimum, log it with its stack trace, or
  rethrow it.
- **Keep the cause.** When translating a low-level exception, pass it on:
  `throw new OrderStoreException("could not save order " + id, e);`.
- **Restore the interrupt.** If you catch `InterruptedException` and can't rethrow it, call
  `Thread.currentThread().interrupt()`, so code higher up can still see that the thread was asked to stop.
- **Multi-catch:** `catch (IOException | SQLException e)` handles several types with one block.

## try-with-resources

Any `AutoCloseable` declared in the `try (...)` header is closed automatically, **in reverse order** of
declaration, whether the body succeeds or throws.

If the body throws and `close()` also throws, the body's exception is the one that propagates. The `close()`
exceptions are attached as **suppressed** exceptions (`getSuppressed()`), so nothing is lost. A hand-written
`finally { resource.close(); }` would instead replace the original exception with the close failure.

## `finally` and return

`finally` runs after `try` and `catch`, even after a `return`. It doesn't run if `try` never finishes (an
endless loop or a blocked call), if the JVM stops inside it (`System.exit`, `Runtime.halt`, a crash or `kill -9`),
or in a daemon thread that is still in `try` when the JVM exits. There's no "killing the thread" case to add:
`Thread.stop()` throws `UnsupportedOperationException` since Java 20. A `return` inside `finally` overrides the `try` block's return value and **silently discards** any
exception. Never return or throw from `finally`.

## Worked example

Save as `ResourcesDemo.java`.

```java
public class ResourcesDemo {
    static class Resource implements AutoCloseable {
        private final String name;

        Resource(String name) {
            this.name = name;
            System.out.println("open " + name);
        }

        @Override
        public void close() {
            System.out.println("close " + name);
            throw new IllegalStateException("close failed: " + name);
        }
    }

    @SuppressWarnings("finally")
    static int finallyWins() {
        try {
            throw new RuntimeException("lost");
        } finally {
            return 2;                       // discards the exception: never do this
        }
    }

    public static void main(String[] args) {
        try (var a = new Resource("a"); var b = new Resource("b")) {
            throw new RuntimeException("body failed");
        } catch (RuntimeException e) {
            System.out.println("caught " + e.getMessage());
            for (Throwable s : e.getSuppressed()) System.out.println("suppressed " + s.getMessage());
        }
        System.out.println(finallyWins());
    }
}
```

Run `java ResourcesDemo.java`. Expected output:

```text
open a
open b
close b
close a
caught body failed
suppressed close failed: b
suppressed close failed: a
2
```

## Custom exceptions

Create one when callers need to handle it differently from existing types, or when it carries useful data (an
order id, a retry-after time). Extend `RuntimeException` or `Exception`, offer a constructor that takes a cause,
and give it a name that describes the problem (`InsufficientFundsException`), not the layer.

## Interview questions

**Q: Can an overriding method declare more checked exceptions than the method it overrides?**
No. It may declare the same checked exceptions, narrower ones (`FileNotFoundException` for `IOException`) or none,
and any unchecked ones. `void read() throws Exception` overriding `void read() throws IOException` doesn't compile:
callers holding the parent type would face an exception they were never told about.

**Q: Why does `paths.stream().map(Files::readString)` not compile?**
`Function.apply` declares no checked exceptions, and `Files.readString` throws `IOException`; javac reports
"incompatible thrown types IOException in functional expression". Catch it inside the lambda and rethrow it as
`UncheckedIOException`, keeping the cause, or use a plain loop when the caller should handle `IOException` itself.

**Q: What does a `NullPointerException` message tell you in Java 21?**
Exactly which value was null, for example `Cannot invoke "Customer.name()" because the return value of
"Order.customer()" is null`. These helpful messages (JEP 358) arrived in Java 14 and have been on by default since
Java 15, so a chained call no longer hides which link was null.

**Q: A task submitted to an `ExecutorService` throws. Where does the exception go?**
With `submit`, it is stored in the `Future`, and `get()` throws an `ExecutionException` whose cause is the original;
if nobody calls `get()`, it is never seen. With `execute`, it reaches the thread's uncaught-exception handler. So
always call `get()`, or handle errors inside the task.

**Q: A static initializer throws. What happens the first and the second time the class is used?**
The first use gets `ExceptionInInitializerError`, wrapping the original exception. The class is then marked
unusable, so every later use gets `NoClassDefFoundError: Could not initialize class ...`. Since Java 18 that error's
cause is an `ExceptionInInitializerError` naming the original exception and thread, with the original stack trace
(checked on JDK 21); before Java 18 the later errors had no cause at all. The first error in the log is still the
clearest one to read.

**Q: Are exceptions expensive?**
Mostly because of `fillInStackTrace`, which walks the stack when the exception is created; throwing and catching
costs less. Don't use exceptions for normal control flow. A hot-path exception without a stack trace can call the
protected constructor `super(message, null, false, false)`, but you lose the stack trace when you need it most.

## Practise it

**Practice:** A method reads a file, parses each line as an order, and saves the orders to a database. List every
exception it can meet. For each, decide whether to catch it there, translate it, or let it propagate, and say
what the caller should see.

## References
- [The try-with-resources statement](https://docs.oracle.com/javase/tutorial/essential/exceptions/tryResourceClose.html)
- [`Throwable.getSuppressed`](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/Throwable.html#getSuppressed())
- [Unchecked exceptions: the controversy](https://docs.oracle.com/javase/tutorial/essential/exceptions/runtime.html)
