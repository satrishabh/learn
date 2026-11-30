## Goal
Design domain boundaries and explain what happens when multiple tasks use them.

## Study guide
Encapsulation keeps domain rules close to the state they protect. Interfaces describe capabilities; polymorphism lets callers use those capabilities without selecting concrete implementations. Prefer a small, meaningful abstraction over a deep hierarchy.

Use records for transparent data carriers and sealed hierarchies when the allowed variants form a controlled set. A record can still contain mutable objects. Generics express type constraints; bounds and wildcards should follow whether an API reads or writes values. Reflection accesses runtime type information but adds coupling and can bypass ordinary design boundaries.

Callable represents work that returns a result; Future represents its eventual outcome. Plan how callers handle failure, interruption, cancellation, and executor shutdown. Sharing mutable state requires a deliberate synchronization policy.

## Practice
Model a library loan service with a repository interface and an in-memory implementation. Run two attempts to borrow the same copy concurrently. Define a single successful borrower as the acceptance criterion.

## Self-review
Identify the operation that must be atomic. Explain why making each repository method thread-safe may still leave a multi-step borrowing workflow unsafe.