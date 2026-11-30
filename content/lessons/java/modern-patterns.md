## Modern Java patterns

- Prefer **immutability**: records, `List.of`, final fields
- Return `Optional` from lookups instead of `null`, but do not use it for fields or parameters
- Use **pattern matching** to replace instanceof chains and visitor boilerplate
- **Text blocks** for SQL and JSON:

```java
String sql = """
    SELECT id, title
    FROM lessons
    WHERE topic_id = ?
    """;
```

- **Structured concurrency** (preview) treats related tasks as one unit:

```java
try (var scope = new StructuredTaskScope.ShutdownOnFailure()) {
    var user = scope.fork(() -> fetchUser(id));
    var progress = scope.fork(() -> fetchProgress(id));
    scope.join().throwIfFailed();
    return new Dashboard(user.get(), progress.get());
}
```

## Practise it

**Practice:** Refactor a class hierarchy into a sealed interface plus records, and replace its if/else chain with a switch expression.