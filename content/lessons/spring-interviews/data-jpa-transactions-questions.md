**Baseline:** Spring Boot 4.2.0 (Spring Data JPA 4.2, Hibernate ORM 7.4, Spring Framework 7.1), Java 21, H2 for the example. **Who this is for:** developers who use Spring Data JPA daily. Step 11 of the Java Interviews track covers N+1 basics, fetch defaults, `LazyInitializationException`, rollback rules and self-invocation; this lesson assumes them and goes further.

## Starter questions

**Q: What does a Spring Data repository give you?**
An interface such as `JpaRepository<Order, Long>` gets an implementation at start-up: CRUD, paging and sorting
from the parent interfaces, plus **derived queries** parsed from method names (`findByStatusAndCreatedAfter`),
`@Query` for JPQL or native SQL, and projections. You write no implementation class unless you add a custom
fragment.

**Q: What are the states of a JPA entity?**
Transient (new, unknown to JPA), managed (in the persistence context, changes tracked and flushed
automatically), detached (was managed, the context has closed) and removed. The persistence context is a
first-level cache and unit of work bound to the transaction: loading the same id twice in it returns the same
object.

**Q: What does `@Transactional` do on a service method?**
Through a proxy, it starts or joins a transaction before the method, binds the connection and `EntityManager`
to the thread, then commits on normal return or rolls back on an unchecked exception. Put it on the service
layer, where a use case begins, not on controllers or repositories one by one.

## Beginner questions

**Q: How does `save()` decide between insert and update?**
`SimpleJpaRepository.save` asks whether the entity is new. With a non-primitive `@Version` field, null means
new; otherwise a null id means new. New entities are `persist`ed; others are `merge`d, which copies state onto a
managed instance and returns **that** instance. A classic bug is to keep using the argument after `save` instead
of the returned object. Inside a transaction, a managed entity needs no `save` at all.

**Q: What are projections and when do you use them?**
A projection fetches only some columns: an interface with getters (`interface OrderSummary { String getRef(); }`),
a record DTO, or a dynamic projection with a `Class<T>` parameter. Use them for read screens and reports. They
skip dirty checking and lazy-loading traps, and move less data.

**Q: `Page` or `Slice`?**
`Page` runs an extra `count` query to know the total; `Slice` fetches one extra row to know whether there is a
next page. On a large table that count can cost more than the page itself, so infinite scroll and APIs with a
"next" link should use `Slice`, or keyset pagination with `Window` and `ScrollPosition`.

**Q: Why does an `@Query` update need `@Modifying`?**
`@Modifying` tells Spring Data to run `executeUpdate` rather than a select. A bulk update bypasses the persistence
context, so managed entities still hold old values; add `clearAutomatically = true`, or reload them.

## Intermediate questions

**Q: Compare the ways to fix N+1.**
| Fix | Good for | Watch out |
|---|---|---|
| `join fetch` in JPQL | One use case, one query | Fetching a collection with paging makes Hibernate paginate in memory, with a warning |
| `@EntityGraph(attributePaths = ...)` | Same, declared on a repository method | Same paging problem for collections |
| `hibernate.default_batch_fetch_size` | Many lazy loads across the app | Turns N queries into N / batch size, not one |
| DTO projection | Read-only screens | Not entities, so nothing to update |

Measure before and after: count statements with Hibernate statistics in a test, as the worked example does.

**Q: Which propagation settings matter, and what does `NESTED` do?**
`REQUIRED` (default) joins or starts. `REQUIRES_NEW` suspends the caller's transaction and needs a **second
connection**. `MANDATORY` fails without an existing transaction, a good guard for methods that must not run
alone. `SUPPORTS`, `NOT_SUPPORTED` and `NEVER` cover non-transactional code. `NESTED` sets a JDBC savepoint inside
the same transaction: suited to plain JDBC, where `DataSourceTransactionManager` allows it by default. With JPA,
the persistence context isn't rolled back to the savepoint, so `JpaTransactionManager` refuses it by default: a
`NESTED` call inside an existing transaction throws `NestedTransactionNotSupportedException` unless
`nestedTransactionAllowed` is set to `true` (checked on Spring Framework 7.1).

**Q: What does `readOnly = true` really change?**
It is a hint. With Hibernate, Spring sets the session's flush mode to manual and its default to read-only, so
there is no dirty checking and no snapshot copies, which saves memory and CPU for large reads. It is passed to
the JDBC driver where supported, and a routing `DataSource` can send it to a replica. It does not stop a native
`UPDATE` from running.

**Q: Optimistic or pessimistic locking?**
Optimistic: a `@Version` column is checked in the `UPDATE ... WHERE version = ?`; a stale write throws
`ObjectOptimisticLockingFailureException`, and you retry or report a conflict (HTTP 409 or 412 with ETags). It
suits low contention and long user think time. Pessimistic: `@Lock(PESSIMISTIC_WRITE)` issues `SELECT ... FOR
UPDATE` and holds a row lock until commit; it suits short, hot contention such as stock counters, at the risk of
waits and deadlocks.

## Final-round questions

**Q: Logs show `UnexpectedRollbackException` though every exception was caught. Explain.**
An inner `@Transactional` method with `REQUIRED` threw a runtime exception. It joined the outer transaction, so
its proxy marked the shared transaction **rollback-only**. The outer method caught the exception and returned
normally, and at commit Spring found the flag, rolled back and threw `UnexpectedRollbackException`. Fix it by
deciding what the business wants: let the exception propagate, use `REQUIRES_NEW` for work that may fail on its
own, or validate before the call instead of catching.

**Q: Under load, requests time out waiting for a database connection, while the database is idle. Why?**
Connections are held while no SQL runs. Usual causes: a `@Transactional` method that calls a slow HTTP service,
`REQUIRES_NEW` taking a second connection per request (two per thread can deadlock the pool), or open-in-view
keeping the connection through view rendering. Check HikariCP's pending-threads metric. Move remote calls
outside the transaction, keep transactions short, and set `spring.jpa.open-in-view=false`.

**Q: You must insert two million rows nightly with JPA. What do you change?**
Turn on JDBC batching (`hibernate.jdbc.batch_size`, `order_inserts`), use `SEQUENCE` ids with a pooled
optimiser, because `IDENTITY` disables insert batching, and flush and clear the persistence context every batch
so it doesn't hold two million objects. Better, ask whether JPA is the tool: `JdbcClient` batch updates, a
database bulk-load command or a Spring Batch chunk step, which gives restartability too.

## Worked example

N+1 counted with Hibernate statistics, a `REQUIRES_NEW` audit row that survives a rollback, and an optimistic
lock conflict. Generate a Spring Boot 4.2 project named `jpa` with **Spring Data JPA** and **H2 Database**, and
replace the generated application class.

Save as `src/main/java/com/example/jpa/JpaApplication.java`:

```java
package com.example.jpa;

import jakarta.persistence.*;
import java.util.ArrayList;
import java.util.List;
import org.hibernate.SessionFactory;
import org.hibernate.stat.Statistics;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.context.annotation.Bean;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

@SpringBootApplication
public class JpaApplication {
    public static void main(String[] args) {
        SpringApplication.run(JpaApplication.class, args).close();
    }

    @Bean
    ApplicationRunner demo(AuthorRepository authors, ProductRepository products, OrderService orders,
                           AuditRepository audits, TransactionTemplate tx, EntityManagerFactory emf) {
        return args -> {
            Statistics stats = emf.unwrap(SessionFactory.class).getStatistics();
            tx.executeWithoutResult(s -> {
                for (String name : List.of("Bloch", "Goetz", "Urma")) {
                    Author a = new Author(name);
                    a.books.add(new Book(name + " vol. 1", a));
                    a.books.add(new Book(name + " vol. 2", a));
                    authors.save(a);
                }
            });

            stats.clear();
            tx.executeWithoutResult(s -> authors.findAll().forEach(a -> a.books.size()));
            System.out.println("findAll, then touch books: " + stats.getPrepareStatementCount() + " statements");
            stats.clear();
            tx.executeWithoutResult(s -> authors.findAllWithBooksBy().forEach(a -> a.books.size()));
            System.out.println("@EntityGraph(books):       " + stats.getPrepareStatementCount() + " statement");

            try {
                orders.place("order-1");
            } catch (IllegalStateException e) {
                System.out.println("place failed: " + e.getMessage());
            }
            System.out.println("orders saved: " + orders.count() + ", audit rows: " + audits.count());

            Product saved = products.save(new Product("lamp"));
            Product mine = products.findById(saved.id).orElseThrow();
            Product theirs = products.findById(saved.id).orElseThrow();
            theirs.price = 30;
            products.save(theirs);                              // version 0 -> 1
            mine.price = 25;
            try {
                products.save(mine);                            // still holds version 0
            } catch (RuntimeException e) {
                System.out.println("stale update: " + e.getClass().getSimpleName());
            }
        };
    }
}

@Entity
class Author {
    @Id @GeneratedValue Long id;
    String name;
    @OneToMany(mappedBy = "author", cascade = CascadeType.ALL) List<Book> books = new ArrayList<>();
    protected Author() {}
    Author(String name) { this.name = name; }
}

@Entity
class Book {
    @Id @GeneratedValue Long id;
    String title;
    @ManyToOne(fetch = FetchType.LAZY) Author author;
    protected Book() {}
    Book(String title, Author author) { this.title = title; this.author = author; }
}

@Entity
class Product {
    @Id @GeneratedValue Long id;
    String name;
    int price;
    @Version int version;
    protected Product() {}
    Product(String name) { this.name = name; }
}

@Entity
class OrderRow {
    @Id @GeneratedValue Long id;
    String ref;
    protected OrderRow() {}
    OrderRow(String ref) { this.ref = ref; }
}

@Entity
class AuditRow {
    @Id @GeneratedValue Long id;
    String message;
    protected AuditRow() {}
    AuditRow(String message) { this.message = message; }
}

interface AuthorRepository extends JpaRepository<Author, Long> {
    @EntityGraph(attributePaths = "books")
    List<Author> findAllWithBooksBy();
}
interface ProductRepository extends JpaRepository<Product, Long> {}
interface OrderRepository extends JpaRepository<OrderRow, Long> {}
interface AuditRepository extends JpaRepository<AuditRow, Long> {}

@Service
class AuditService {
    private final AuditRepository audits;
    AuditService(AuditRepository audits) { this.audits = audits; }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void record(String message) { audits.save(new AuditRow(message)); }
}

@Service
class OrderService {
    private final OrderRepository orders;
    private final AuditService audit;
    OrderService(OrderRepository orders, AuditService audit) { this.orders = orders; this.audit = audit; }

    @Transactional
    public void place(String ref) {
        orders.save(new OrderRow(ref));
        audit.record("attempt " + ref);                 // another bean: goes through the proxy
        throw new IllegalStateException("payment declined");
    }

    public long count() { return orders.count(); }
}
```

Save as `src/main/resources/application.properties`:

```properties
spring.jpa.properties.hibernate.generate_statistics=true
```

Build with `./mvnw -q package -DskipTests`, then run
`java -jar target/jpa-0.0.1-SNAPSHOT.jar --spring.main.banner-mode=off --logging.level.root=off`.

Expected output:

```text
findAll, then touch books: 4 statements
@EntityGraph(books):       1 statement
place failed: payment declined
orders saved: 0, audit rows: 1
stale update: ObjectOptimisticLockingFailureException
```

One query for three authors plus one per author's books makes four; the entity graph joins them into one. The
order rolled back with its transaction, while the audit row committed in its own. `mine` still carried version 0
after `theirs` moved the row to version 1, so its update matched no row.

## Practise it

**Practice:** Replace the `REQUIRES_NEW` with the default propagation and predict both counts. Then catch the
exception inside `place` instead of letting it escape, and predict the counts again. Finally, set
`spring.jpa.properties.hibernate.default_batch_fetch_size=10`, remove the entity graph, and count statements again.

## References
- [Spring Data JPA: reference documentation](https://docs.spring.io/spring-data/jpa/reference/)
- [Spring Framework: transaction propagation](https://docs.spring.io/spring-framework/reference/data-access/transaction/declarative/tx-propagation.html)
- [Spring Framework: @Transactional settings](https://docs.spring.io/spring-framework/reference/data-access/transaction/declarative/annotations.html)
- [Hibernate ORM 7.4 user guide](https://docs.hibernate.org/orm/7.4/userguide/html_single/)
