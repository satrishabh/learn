**Baseline:** Java 21, no preview features unless explicitly stated. **Prerequisites:** Java basics, collections, exceptions, and basic OOP.

## What you will learn
Explain reclamation and choose a collector using workload objectives.

GC starts from roots such as live thread references and traces reachable objects. An object that is no longer useful to the business can still be reachable through a cache or listener. GC does not fix that retention bug. Resource cleanup for files and connections belongs in deterministic lifecycle management, not a promise about when collection happens.

Collectors use combinations of marking, copying, compaction, and concurrent work. Stop-the-world phases pause application execution; concurrent phases also consume CPU. Generational strategies exploit different object lifetimes, but layouts differ: do not describe every collector as Eden, survivor, and old spaces.

G1 uses regions and aims to balance throughput and pause goals. Evacuation moves live objects; allocation pressure, large objects, and retained live data affect behavior. A pause target is a goal, not a guaranteed latency bound.

ZGC targets short pauses with concurrent work. In **Java 21**, generational ZGC is selected with `-XX:+UseZGC -XX:+ZGenerational`; do not assume those exact flags are appropriate for every later release. Serial and Parallel collectors can suit other footprint and throughput objectives.

## Practice
Choose a latency objective and throughput target. Replay the same bounded workload with the default collector, then one alternative available in your JDK. Hold heap and CPU budgets constant and report allocation rate, pause distribution, throughput, and live-set behavior after collection.

## Self-review
Explain why lower GC pauses do not necessarily mean lower request latency. Distinguish allocation churn from a rising retained live set. Report trade-offs and repeat measurements; avoid choosing a collector from one average.

## References
- [GC tuning guide](https://docs.oracle.com/en/java/javase/21/gctuning/index.html)
- [Collector selection](https://docs.oracle.com/en/java/javase/21/gctuning/available-collectors.html)