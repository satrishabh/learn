## Goal
Choose data structures based on operations and preserve correctness under concurrency.

## Study guide
List, set, and map express different contracts: sequence, uniqueness, and key-based lookup. Decide whether ordering, duplicate handling, and lookup or update patterns matter before choosing an implementation.

Comparable defines a type's natural ordering; Comparator supplies an ordering for a particular use. Define tie handling explicitly. Streams describe a processing pipeline; collectors determine the result structure and how values combine. Keep transformations free of shared mutable side effects.

ConcurrentHashMap supports concurrent map operations, but compound workflows still need atomic methods or coordination. CopyOnWriteArrayList copies on modification, so assess the read/write balance. Parallel streams require measurement and a workload that can be split safely.

## Practice
Build a catalogue keyed by book ID. Reject duplicate IDs, filter available books, and group them by author. Specify whether results need sorting. Exercise concurrent reservation of a single book.

## Self-review
Check empty input, duplicate keys, equal sort keys, and simultaneous updates. Explain the cost of a write-heavy workload and why parallel execution is not automatically faster.