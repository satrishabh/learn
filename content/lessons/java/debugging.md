**Baseline:** Java 25 (the tools and messages here are the same on Java 21). **Prerequisites:** "Exceptions: checked and
unchecked, try-with-resources, chaining and what not to catch" and "Build tools: Maven and Gradle side by side,
dependencies, scopes and the wrapper".

## What you will learn

- A routine for finding a bug instead of guessing.
- How to read a stack trace: the top frame, the callers, `Caused by:` and `... n more`.
- Helpful `NullPointerException` messages (since Java 14, JEP 358), and why they sometimes say `<local1>`.
- The debugger, using `jdb`, the JDK's command-line debugger: breakpoints, stepping, and looking at variables. The
  same ideas are buttons in an IDE.
- Debugging a program that runs somewhere else, with the JDWP agent, and doing it without opening a port to the
  network.
- Thread dumps with `jcmd`, for a program that hangs instead of failing.

Where this shows up: every day of work, in every on-call incident ("the service stopped answering"), and in
interviews as "how would you debug this?" and "what does this stack trace tell you?". Logging is the next lesson.

## A routine for any bug

Most debugging time is lost by changing code before knowing the cause. A routine keeps you honest:

```mermaid
flowchart LR
    accTitle: A debugging routine
    accDescr: Reproduce the bug reliably, read the evidence such as the stack trace, form one guess about the cause, check the guess with a breakpoint or extra output, then fix it and add a test that failed before the fix. If the check disproves the guess, go back to reading the evidence.
    A["Reproduce it"] --> B["Read the evidence<br/>stack trace, message, input"]
    B --> C["One guess<br/>about the cause"]
    C --> D{"Check it<br/>breakpoint or output"}
    D -->|"guess wrong"| B
    D -->|"guess right"| E["Fix, and add a test<br/>that failed before"]
```

The test at the end matters: it proves the fix, and it stops the bug from coming back.

## Reading a stack trace

When an exception is not caught anywhere, the thread ends, and by default its name and stack trace are printed to
standard error (`ThreadGroup.uncaughtException`). In the worked example, the program then exited with status 1. It
ends with this trace:

```text
Exception in thread "main" java.lang.IllegalStateException: bad order line: streams, two
	at Orders.loadLine(Orders.java:15)
	at Orders.total(Orders.java:21)
	at Orders.main(Orders.java:37)
Caused by: java.lang.NumberFormatException: For input string: "two"
	at java.base/java.lang.NumberFormatException.forInputString(NumberFormatException.java:67)
	at java.base/java.lang.Integer.parseInt(Integer.java:565)
	at java.base/java.lang.Integer.parseInt(Integer.java:662)
	at Orders.parseQuantity(Orders.java:7)
	at Orders.loadLine(Orders.java:13)
	... 2 more
```

How to read it:

- **The first line** is the exception's class and its message. Read the message first: here it already names the bad
  input.
- **Each `at` line is a frame**, newest first. The top frame is where the exception was created (here `loadLine`,
  line 15), and each line below is the caller of the one above.
- **`Caused by:`** is the exception passed as the cause when this one was created (`new IllegalStateException(...,
  e)`). With several `Caused by:` sections, the last one is usually the original failure, so read the trace from the
  bottom section up.
- **`... 2 more`**: the `Throwable` documentation explains that these frames are the same as the last frames of the
  enclosing trace (`total` and `main`), so they are not printed twice.
- **`java.base/` frames** are inside the JDK. Look for the first frame in **your** code below them: here
  `Orders.parseQuantity`, line 7, which called `Integer.parseInt` with `"two"`.

```mermaid
flowchart TD
    accTitle: The parts of a stack trace
    accDescr: The first line gives the exception class and message. The frames below it run from the newest, where the exception was created, to the oldest, main. A Caused by section repeats the same layout for the cause; its last frames are replaced by "... n more" when they match the enclosing trace. The first frame in your own code inside the cause is usually where to start.
    A["Exception class: message<br/>(read first)"] --> B["at newest frame<br/>where it was created"]
    B --> C["at callers ...<br/>down to main"]
    C --> D["Caused by: the original failure"]
    D --> E["JDK frames (java.base/...)"]
    E --> F["first frame in your code<br/>start here"]
    F --> G["... n more<br/>same as the frames above"]
```

Trace lines include line numbers because `javac` writes line-number information into class files by default.

## Helpful NullPointerException messages

Before Java 14, a `NullPointerException` from `a.b().c().length()` gave a line number and no message, so you could
not tell which of three calls returned `null`. JEP 358 (delivered in JDK 14) added messages that name the null
expression, and since JDK 15 they are on by default (the JDK 15 release notes, JDK-8233014).

From the worked example's `titleLength`, compiled the default way:

```text
NPE message: Cannot invoke "String.length()" because "<local1>" is null
```

`<local1>` is a local variable without a name. JEP 358 explains that the message uses the variable's name only if
the class file has a local variable table; otherwise it says `<local i>` or `<parameter i>`. By default, `javac` writes
only line numbers and the source file name; `javac -g` adds local variables too. Compiled with `-g`, the same line
reports (real output):

```text
NPE message: Cannot invoke "String.length()" because "title" is null
```

Maven compiled with debug information without being asked in the build lessons: its log says
`Compiling 1 source file with javac [debug release 25]`. The messages can be turned off with
`-XX:-ShowCodeDetailsInExceptionMessages`; then `getMessage()` returns `null` again.

## The debugger

A debugger stops the program at a **breakpoint** so you can look at its variables, then runs it a line at a time.
`jdb` is the JDK's command-line debugger. A bug to find:

```java
public class Average {
    static double average(int[] scores) {
        int sum = 0;
        for (int s : scores) sum += s;
        double avg = sum / scores.length;
        return avg;
    }

    public static void main(String[] args) {
        System.out.println("average " + average(new int[] {90, 85, 70}));
    }
}
```

It prints `average 81.0`, but (90 + 85 + 70) / 3 is 81.67. Compile with `-g` so the debugger can show local
variables, then start `jdb`:

```text
$ javac -g -d dbg Average.java
$ jdb -classpath dbg -sourcepath . Average
```

The session (real output, JDK 25). A line that starts with a prompt (`>` or `main[1]`) shows the command typed there:

```text
Initializing jdb ...
> stop at Average:5
Deferring breakpoint Average:5.
It will be set after the class is loaded.
> run
run Average
Set uncaught java.lang.Throwable
Set deferred uncaught java.lang.Throwable
> 
VM Started: Set deferred breakpoint Average:5

Breakpoint hit: "thread=main", Average.average(), line=5 bci=33
5            double avg = sum / scores.length;

main[1] locals
Method arguments:
scores = instance of int[3] (id=460)
Local variables:
sum = 245
main[1] dump scores
 scores = {
90, 85, 70
}
main[1] print sum / scores.length
 sum / scores.length = 81
main[1] where
  [1] Average.average (Average.java:5)
  [2] Average.main (Average.java:10)
main[1] next
Step completed: "thread=main", Average.average(), line=6 bci=39
6            return avg;

main[1] print avg
 avg = 81.0
main[1] cont
> average 81.0

The application exited
```

The input is right (`sum = 245`), and `sum / scores.length` is already 81 before it reaches the `double`: both
operands are `int`, so the division is an integer division. The fix is `(double) sum / scores.length`.

`jdb`'s own `help` lists the commands used here:

| Command | What it does |
|---|---|
| `stop at Class:line`, `stop in Class.method` | set a breakpoint |
| `run`, `cont` | start the program; continue from a breakpoint |
| `locals`, `print expr`, `dump expr` | show local variables, a value, or all of an object |
| `where` | show the current thread's stack |
| `next`, `step`, `step up` | run one line, stepping over calls; run one line, stepping into calls; run until the method returns |
| `catch ExceptionClass` | stop where that exception is thrown |

An IDE debugger has the same operations as buttons: IntelliJ IDEA calls them Step Over (F8), Step Into (F7) and
Step Out (Shift+F8). IDEs also offer breakpoints with a condition (stop only when `i == 999`) and field
watchpoints, which stop when a field is read or written. A conditional breakpoint saves stepping through 999 loop
passes to reach the one that fails.

## Debugging a program running elsewhere

A JVM started with the JDWP agent accepts a debugger over a socket. The JPDA connection documentation gives the
options:

```text
-agentlib:jdwp=transport=dt_socket,server=y,suspend=y,address=8000
```

- `server=y`: the JVM listens and the debugger connects to it.
- `suspend=y` (the default): wait for the debugger before running `main`. Use `suspend=n` to start right away.
- `address=8000`: listen on port 8000 **at the loopback address only**, according to the documentation.
  `address=*:8000` listens on every network interface; the `allow=` option limits which addresses may connect.

A debugger can read and change everything in the program, so keep the port on loopback and reach a remote machine
through an SSH tunnel or your platform's port forwarding. A real session: the program printed
`Listening for transport dt_socket at address: 8000` and waited, `netstat` showed the port bound to `127.0.0.1:8000`,
and `jdb` attached from another terminal:

```text
$ jdb -connect com.sun.jdi.SocketAttach:hostname=localhost,port=8000 -sourcepath .
```

After `stop at Average:5` and `cont`, it hit the same breakpoint as before. IntelliJ IDEA's remote debug guide uses
the same agent option, with `suspend=n` and `address=*:5005`.

## When the program hangs: thread dumps

A program that hangs prints no stack trace. Ask the JVM for the stacks of all its threads instead:

```text
$ jcmd -l                        (lists running Java processes and their ids)
$ jcmd <pid> Thread.print
```

The `jstack` tool does the same, but its documentation marks it "experimental and unsupported"; `jcmd` is the
documented way. For two threads that take the same two locks in opposite order, `Thread.print` on JDK 25 ended with:

```text
Found one Java-level deadlock:
=============================
"payer":
  waiting to lock monitor 0x000001da12496a20 (object 0x000000071221d878, a java.lang.Object),
  which is held by "auditor"

"auditor":
  waiting to lock monitor 0x000001da12496c70 (object 0x000000071221d868, a java.lang.Object),
  which is held by "payer"

Java stack information for the threads listed above:
===================================================
"payer":
	at Transfers.lambda$main$0(Transfers.java:13)
	- waiting to lock <0x000000071221d878> (a java.lang.Object)
	- locked <0x000000071221d868> (a java.lang.Object)
...
Found 1 deadlock.
```

Each thread's entry earlier in the dump also shows its state, here `java.lang.Thread.State: BLOCKED (on object
monitor)`. Name your threads (`new Thread(task, "payer")`): `Thread-0` tells you nothing in a dump. Take two or three
dumps a few seconds apart: a thread that sits in the same frame in all of them is stuck there. Preventing deadlocks is
covered in "Locks, conditions and deadlock prevention".

## Common mistakes

- Changing code before reading the whole trace, especially the `Caused by:` sections.
- Catching an exception and throwing a new one without passing the cause, which deletes the original trace.
- `e.printStackTrace()` or an empty `catch` block in place of handling the exception.
- Debugging without `-g`, then wondering why the debugger shows no local variables.
- `address=*:8000` on a machine reachable from a network, or leaving the agent on in production.
- Unnamed threads, and a single thread dump taken as proof of where a program is stuck.
- Fixing the bug without a test that failed before the fix.

## Worked example

`Orders.java` adds up order quantities and fails on a bad line. It also catches a `NullPointerException` to print
its message.

```java
import java.util.List;

public class Orders {
    record Lesson(String title) {}

    static int parseQuantity(String field) {
        return Integer.parseInt(field.trim());              // throws for "two"
    }

    static int loadLine(String line) {
        String[] parts = line.split(",");
        try {
            return parseQuantity(parts[1]);
        } catch (NumberFormatException e) {
            throw new IllegalStateException("bad order line: " + line, e);   // keep the cause
        }
    }

    static int total(List<String> lines) {
        int sum = 0;
        for (String line : lines) sum += loadLine(line);
        return sum;
    }

    static int titleLength(Lesson lesson) {
        String title = lesson.title();
        return title.length();                               // NullPointerException when title is null
    }

    public static void main(String[] args) {
        System.out.println("total " + total(List.of("java-basics,3", "streams,2")));
        try {
            titleLength(new Lesson(null));
        } catch (NullPointerException e) {
            System.out.println("NPE message: " + e.getMessage());
        }
        System.out.println("total " + total(List.of("java-basics,3", "streams, two")));
    }
}
```

Compile and run it (`javac Orders.java`, then `java Orders`). The output (JDK 25), standard output and then the
stack trace on standard error:

```text
total 5
NPE message: Cannot invoke "String.length()" because "<local1>" is null
Exception in thread "main" java.lang.IllegalStateException: bad order line: streams, two
	at Orders.loadLine(Orders.java:15)
	at Orders.total(Orders.java:21)
	at Orders.main(Orders.java:37)
Caused by: java.lang.NumberFormatException: For input string: "two"
	at java.base/java.lang.NumberFormatException.forInputString(NumberFormatException.java:67)
	at java.base/java.lang.Integer.parseInt(Integer.java:565)
	at java.base/java.lang.Integer.parseInt(Integer.java:662)
	at Orders.parseQuantity(Orders.java:7)
	at Orders.loadLine(Orders.java:13)
	... 2 more
```

The program exits with status 1.

What to notice:

- `total 5` comes from two good lines. The third call fails on `"streams, two"`.
- The NPE message names `String.length()` and `<local1>`, because this compile had no `-g`.
- The `Caused by:` trace starts in the JDK; the first `Orders` frame in it, `parseQuantity` at line 7, is where the
  bad value was parsed.
- `... 2 more` stands for `Orders.total` and `Orders.main`, which the outer trace already shows.

## Practice and self-review

1. Remove the cause from `new IllegalStateException(..., e)` and run the example again. What disappears from the
   trace, and what can you no longer find out?
2. Compile `Orders.java` with `javac -g` and run it: how does the NPE message change?
3. Debug `Average` with `jdb` yourself. Then add `catch java.lang.ArithmeticException` and call `average(new int[0])`.
   Where does `jdb` stop?
4. The Practice room exercise for this lesson gives you a program with two bugs to find with the trace and the
   debugger.

Self-review: in a trace with two `Caused by:` sections, which section do you read first, and why?

## References

- [Throwable (JDK 25 API): printStackTrace, causes and the "... n more" notation](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/lang/Throwable.html)
- [ThreadGroup.uncaughtException (JDK 25 API): the default report on standard error](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/lang/ThreadGroup.html#uncaughtException(java.lang.Thread,java.lang.Throwable))
- [JEP 358: Helpful NullPointerExceptions (JDK 14)](https://openjdk.org/jeps/358)
- [JDK 15 release notes: ShowCodeDetailsInExceptionMessages enabled by default](https://www.oracle.com/java/technologies/javase/15-relnote-issues.html)
- [The javac command (JDK 25): -g and the default debugging information](https://docs.oracle.com/en/java/javase/25/docs/specs/man/javac.html)
- [The jdb command (JDK 25): breakpoints, stepping and exceptions](https://docs.oracle.com/en/java/javase/25/docs/specs/man/jdb.html)
- [JPDA connection and invocation (JDK 25): -agentlib:jdwp options and address](https://docs.oracle.com/en/java/javase/25/docs/specs/jpda/conninv.html)
- [The jcmd command (JDK 25): Thread.print](https://docs.oracle.com/en/java/javase/25/docs/specs/man/jcmd.html)
- [The jstack command (JDK 25): experimental and unsupported](https://docs.oracle.com/en/java/javase/25/docs/specs/man/jstack.html)
- [IntelliJ IDEA: stepping through the program](https://www.jetbrains.com/help/idea/stepping-through-the-program.html)
- [IntelliJ IDEA: breakpoints (conditions and field watchpoints)](https://www.jetbrains.com/help/idea/using-breakpoints.html)
- [IntelliJ IDEA: remote debugging tutorial](https://www.jetbrains.com/help/idea/tutorial-remote-debug.html)
