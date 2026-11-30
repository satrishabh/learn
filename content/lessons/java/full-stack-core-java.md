## Goal
Trace a Java program from source to execution and organize a small project that someone else can build.

## Study guide
The JDK supplies development tools; the JVM executes compiled bytecode. Keep the project JDK and build configuration aligned. Maven or Gradle should describe dependencies and the repeatable build rather than relying on an IDE's local settings.

Separate parsing, validation, and business rules. Use packages to group responsibilities; introduce explicit Java modules when dependency boundaries need enforcement. Debug with breakpoints and inspect values before changing code.

For text processing, distinguish literal replacement from regular expressions. Make validation rules explicit: a simple email pattern is an input-format check, not proof that a mailbox exists. Immutable objects must also protect mutable values passed into or returned from them.

## Practice
Create a command-line contact validator with separate validation and reporting packages. Reject blank input, report invalid entries, and print a count of accepted contacts. Add unit tests for empty input, valid input, and malformed input.

## Self-review
Explain the roles of compiler, class loader, and JVM. Show how to build outside the IDE. Explain why a final reference alone does not make its referenced object immutable.