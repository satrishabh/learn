**Baseline:** Java 21. **Prerequisites:** JDK setup and basics (variables, methods, `main`).

## What you will learn
You will choose between Java's three main ways to model things: a **class** that owns changing state and
protects its rules, an **interface** that describes a contract, and a **record** that carries data. You will
also see where sealed interfaces fit.

## Classes: state plus the rules that protect it
A class bundles fields with the methods that change them. Make fields `private` so that the only way to change
them is through methods that check the rules. These rules are the class's **invariants**: things that must
always be true, such as "a shelf never holds more books than its capacity".

- Check invariants in the **constructor**, so that an invalid object can never exist.
- Make fields `final` when they never change after construction.
- Don't return internal mutable collections. Return a copy (`List.copyOf`) or an unmodifiable view, or callers
  can break your invariants without calling your methods.
- Give a class a behaviour-shaped API (`add`, `remove`, `isFull`), not a getter and setter for every field.

## Interfaces: a contract callers depend on
An interface says **what** an object can do, not how. Code that depends on `Notifier` works with an email
notifier, a console notifier or a test fake, without changing.

- A class can implement many interfaces, but extend only one class.
- **Default methods** give an interface behaviour built on its abstract methods, like `sendAll` in the example
  below. They can't hold state.
- Keep interfaces small and named after a role (`Notifier`, `Clock`, `OrderRepository`).
- Don't add an interface for every class. Add one when there are two implementations, or when tests need a fake.

## Records: transparent data carriers
`record Book(String isbn, String title) {}` declares a final class with:
- private final fields;
- a canonical constructor;
- accessors named after the components (`isbn()`, not `getIsbn()`);
- `equals`, `hashCode` and `toString` based on all components.

Validate and normalise in a **compact constructor**: it runs before the fields are assigned, and you can reassign
the parameters. Records can implement interfaces and have static and instance methods. They can't extend
another class or declare extra instance fields.

Records are only **shallowly** immutable. A record holding a `List` should copy it in the compact constructor
with `List.copyOf`.

**When to use which:** use a record for a value defined entirely by its data (a `Book`, a `Money`, a request DTO).
Use a class when the object has identity, or state that changes over time under rules (a `Shelf`, a
`ShoppingCart`). Use an interface for a role that has, or will have, more than one implementation.

## Sealed interfaces
A **sealed** interface lists every type allowed to implement it:

```java
sealed interface Shape permits Circle, Square {}
record Circle(double radius) implements Shape {}
record Square(double side) implements Shape {}
```

A `switch` over a `Shape` can then cover every case with no `default`. Adding a `Triangle` makes the compiler
flag every switch that doesn't handle it. The Java 17 to 21 features lesson goes further, with record patterns.

## Worked example
Save as `LibraryDemo.java`.

```java
import java.util.ArrayList;
import java.util.List;

public class LibraryDemo {
    interface Notifier {
        void send(String to, String message);

        default void sendAll(List<String> recipients, String message) {
            for (String to : recipients) send(to, message);
        }
    }

    static class ConsoleNotifier implements Notifier {
        @Override
        public void send(String to, String message) {
            System.out.println("to " + to + ": " + message);
        }
    }

    record Book(String isbn, String title) {
        Book {
            if (isbn == null || isbn.isBlank()) throw new IllegalArgumentException("isbn is required");
            title = title.strip();
        }
    }

    static class Shelf {
        private final int capacity;
        private final List<Book> books = new ArrayList<>();

        Shelf(int capacity) {
            if (capacity < 1) throw new IllegalArgumentException("capacity must be at least 1");
            this.capacity = capacity;
        }

        boolean add(Book book) {
            if (books.size() == capacity || books.contains(book)) return false;
            return books.add(book);
        }

        List<Book> books() {
            return List.copyOf(books);      // callers can read, but can't change the shelf
        }
    }

    public static void main(String[] args) {
        var shelf = new Shelf(2);
        System.out.println(shelf.add(new Book("978-0", "  Java Basics ")));
        System.out.println(shelf.add(new Book("978-0", "Java Basics")));    // equal record: a duplicate
        System.out.println(shelf.add(new Book("978-1", "Concurrency")));
        System.out.println(shelf.add(new Book("978-2", "Clean Design")));   // the shelf is full
        System.out.println(shelf.books().get(0));

        Notifier notifier = new ConsoleNotifier();
        notifier.sendAll(List.of("asha", "ravi"), shelf.books().size() + " books on the shelf");

        try {
            new Book(" ", "No ISBN");
        } catch (IllegalArgumentException e) {
            System.out.println("rejected: " + e.getMessage());
        }
    }
}
```

Compile with `javac --release 21 LibraryDemo.java`, then run `java LibraryDemo`. Expected output:

```text
true
false
true
false
Book[isbn=978-0, title=Java Basics]
to asha: 2 books on the shelf
to ravi: 2 books on the shelf
rejected: isbn is required
```

The second `add` returns `false` because the compact constructor stripped the first title, so the two records
have equal components, and records compare by value.

## Practice and self-review
- Remove `title = title.strip();` and run again. Three lines of output change. Why does the second `add`
  now succeed, and why does that make the third one fail?
- Change `books()` to return `books` directly. Write two lines of caller code that break the capacity rule.
- Add a `remove(String isbn)` method to `Shelf`. Should it be on the record or the class? Why?
- Add an `EmailNotifier` that only collects messages in a list, and use it to test `sendAll` without printing.
- In one sentence each: when would you choose a record, a class and an interface?

## References
- [Records (Java 21 language guide)](https://docs.oracle.com/en/java/javase/21/language/records.html)
- [Sealed classes and interfaces](https://docs.oracle.com/en/java/javase/21/language/sealed-classes-and-interfaces.html)
- [Interfaces and default methods (dev.java)](https://dev.java/learn/interfaces/)
