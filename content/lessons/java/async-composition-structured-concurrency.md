**Baseline:** Java 21, no preview features unless explicitly stated. **Prerequisites:** Java basics, collections, exceptions, and basic OOP.

## What you will learn
Compose asynchronous results and distinguish stable Java 21 APIs from previews.

CompletableFuture can transform a result with thenApply, flatten dependent asynchronous work with thenCompose, and combine independent results with thenCombine. Non-async continuations can run in the completing thread. Async methods without an explicit executor generally use the common ForkJoinPool; do not casually put blocking service calls there.

Define failure propagation with exceptionally, handle, or whenComplete according to whether the stage recovers, transforms, or observes an outcome. A fallback must not silently turn an authentication failure into successful access. A CompletableFuture timeout does not guarantee cancellation of its underlying operation.

Structured concurrency groups child tasks within a parent lifetime and makes failure and cancellation policy explicit. **StructuredTaskScope and scoped values are preview APIs in Java 21.** Their API shape changes across releases. Study the lifecycle concepts first; ordinary examples in this pack do not require preview flags.

## Practice
Combine an account lookup and a notification-preferences lookup using explicit executors. Give each dependency an operation-level timeout. Define whether a preferences failure may use a default and whether an account failure fails the whole request.

## Self-review
Test success, partial failure, timeout, and interruption. Document where each stage executes and whether underlying work stops when the caller stops waiting. Explain what problem structured child-task lifetimes solve that simply collecting Futures does not.

## References
- [CompletableFuture and execution policies](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/package-summary.html)
- [Java 21 virtual-thread guide](https://docs.oracle.com/en/java/javase/21/core/virtual-threads.html)