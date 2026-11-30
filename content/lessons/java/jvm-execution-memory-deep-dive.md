**Baseline:** Java 21, no preview features unless explicitly stated. **Prerequisites:** Java basics, collections, exceptions, and basic OOP.

## What you will learn
Trace a program through loading and execution, then connect memory areas to failure symptoms.

Compilation produces class files. The JVM loads classes, verifies bytecode, links symbolic references, and initializes classes before applicable uses. Parent delegation is a common class-loader model, not a rule that every custom loader must follow. Class identity includes its defining loader, which matters for plugin isolation and apparent duplicate types.

Each platform thread has call frames holding local variables and operand stacks. Objects are managed on the heap; HotSpot stores class metadata in native metaspace and compiled machine code in a code cache. Virtual-thread stacks have a different implementation and can reside in heap stack chunks: avoid assuming one dedicated native stack per virtual thread.

HotSpot combines interpretation and just-in-time compilation. Profiling guides inlining and optimization; assumptions can later be invalidated and code deoptimized. Escape analysis may eliminate allocations, so an object in source does not guarantee a corresponding heap allocation in optimized execution.

## Diagnostic lab
Use a disposable application with a retained collection, a deep recursive call, and repeated hot-method calls as separate scenarios. Inspect bytecode with `javap -c ClassName`. Before inspecting a running process, list it with `jcmd -l`, then replace PID below with its actual number:

```text
jcmd PID VM.flags
jcmd PID GC.heap_info
jcmd PID Compiler.codecache
jcmd PID VM.classloader_stats
```

## Self-review
Distinguish stack overflow, heap exhaustion, metaspace growth, and native-memory exhaustion. Explain why process memory exceeds the Java heap and why warm-up affects timing. Record observations rather than assuming exact object sizes or one heap layout for every collector.

## References
- [Java 21 VM guide](https://docs.oracle.com/en/java/javase/21/vm/index.html)
- [jcmd diagnostic commands](https://docs.oracle.com/en/java/javase/21/docs/specs/man/jcmd.html)