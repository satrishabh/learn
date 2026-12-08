**Baseline:** Java 21, Jakarta Persistence 3.2 with Hibernate ORM 7; the runnable demo uses JDBC and H2 2.5.
**Prerequisites:** "JDBC transactions and database access" and "Collections and stream processing lab".

## What you will learn
You will map an author-and-book relationship with the right owner, cascades and fetch types, see why a list page
can send one query per row (the **N+1 problem**), and fix it with fetch joins, batch fetching or DTO projections.
You will also learn how to make Hibernate's SQL visible, so you can prove the fix.

## Ownership, cardinality and lifecycle
Describe the relationship in words before you write annotations: "a book has exactly one author; an author has
many books; books outlive their author's profile". Then map it:

```java
@Entity
public class Author {
    @Id @GeneratedValue
    Long id;

    String name;

    @OneToMany(mappedBy = "author")       // inverse side: the foreign key lives in book
    List<Book> books = new ArrayList<>();

    void addBook(Book book) {             // keep both sides in step
        books.add(book);
        book.author = this;
    }
}

@Entity
public class Book {
    @Id @GeneratedValue
    Long id;

    String title;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)  // owning side; the default would be EAGER
    @JoinColumn(name = "author_id")
    Author author;
}
```

- The side with the foreign key, `Book.author`, is the **owning side**. Hibernate writes the column from it. A
  change made only to `Author.books`, the `mappedBy` side, is not saved. Use a helper such as `addBook` that
  sets both.
- **Cascades** are lifecycle decisions. `cascade = CascadeType.ALL` with `orphanRemoval = true` fits parts that
  can't exist alone, such as order lines in an order. Never cascade `REMOVE` from a book to its author: deleting
  one book would also try to delete its author, who may still have other books.

## Lazy, eager and the N+1 problem
Jakarta Persistence fetches `@ManyToOne` and `@OneToOne` **eagerly** by default, and collections **lazily**.
Eager is a trap: every query for books then loads authors too, even when nobody reads them. Make every
association `LAZY`, and decide per use case what to load.

A lazy association is a proxy. Reading it inside an open persistence context runs a query. Reading it after the
transaction has ended throws `LazyInitializationException`.

Now picture a list endpoint that loads a page of 10 books and calls `book.author.name` for each one. That is 1
query for the page, then 1 more query for each author not loaded yet. The query count grows with the page. Fixes:

| Fix | How | SQL for one page |
|---|---|---|
| Fetch join | `select b from Book b join fetch b.author` | 1 query with a join |
| Entity graph | `@NamedEntityGraph` with a `jakarta.persistence.fetchgraph` hint, or Spring Data's `@EntityGraph` | 1 query with a join |
| Batch fetching | `@BatchSize(size = 50)` or `hibernate.default_batch_fetch_size` | the page, then 1 `IN` query |
| DTO projection | `select new com.example.BookView(b.id, b.title, a.name) from Book b join b.author a` | 1 query, no entities |

A DTO projection also keeps persistence details out of your API response: no lazy proxies to serialise, and no
`Author.books` to loop back into.

## Pagination and filters
A fetch join on a **to-one** association pages correctly. A fetch join on a **collection** multiplies rows, so
Hibernate can't apply `LIMIT` in SQL. It loads every matching row, logs a warning and pages in memory. Set
`hibernate.query.fail_on_pagination_over_collection_fetch=true` to make that an error. To page parents with their
collections, page the IDs first, then fetch those parents with their collections.

Always order a page by something unique, such as `order by b.id`. For optional filters, the Criteria API builds the
`where` clause only when the filter is present, so the database still does the filtering:

```java
CriteriaBuilder cb = em.getCriteriaBuilder();
CriteriaQuery<Book> q = cb.createQuery(Book.class);
Root<Book> b = q.from(Book.class);
b.fetch("author");
if (title != null) {
    q.where(cb.like(cb.lower(b.get("title")), "%" + title.toLowerCase() + "%"));
}
q.orderBy(cb.asc(b.get("id")));
List<Book> books = em.createQuery(q).setFirstResult(page * size).setMaxResults(size).getResultList();
```

## Make the SQL visible
Set the `org.hibernate.SQL` logger to `DEBUG` to log each statement. Set `org.hibernate.orm.jdbc.bind` to
`TRACE` to add the parameter values. For tests, set `hibernate.generate_statistics=true` and assert on
`Statistics.getPrepareStatementCount()`, so a future change can't bring the N+1 back unnoticed.

Load everything the response needs inside the transactional service method, then map it to DTOs. Spring Boot
enables `spring.jpa.open-in-view` by default and logs a warning about it. It keeps the persistence context open
while the response is written, so lazy loading still "works" there, and N+1 queries hide in the web layer. Many
teams turn it off.

## Worked example
Running Hibernate needs a dozen jars and a build tool. This demo uses plain JDBC instead, so that you can count
every statement yourself. Each method sends the same pattern of SQL that Hibernate sends for the strategy in its
comment. Save as `LoadingDemo.java`.

```java
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/** Counts the SQL statements that three loading strategies need for one page of books. */
public class LoadingDemo {
    record BookView(long id, String title, String author) {}

    static int statements;

    static List<Object[]> query(Connection con, String sql, List<Object> params) throws SQLException {
        statements++;
        try (PreparedStatement ps = con.prepareStatement(sql)) {
            for (int i = 0; i < params.size(); i++) ps.setObject(i + 1, params.get(i));
            try (ResultSet rs = ps.executeQuery()) {
                int columns = rs.getMetaData().getColumnCount();
                List<Object[]> rows = new ArrayList<>();
                while (rs.next()) {
                    Object[] row = new Object[columns];
                    for (int c = 0; c < columns; c++) row[c] = rs.getObject(c + 1);
                    rows.add(row);
                }
                return rows;
            }
        }
    }

    /** Page of books, optionally filtered by title. The filter is added only when present. */
    static List<Object[]> bookPage(Connection con, String select, String titleFilter, int page, int size)
            throws SQLException {
        List<Object> params = new ArrayList<>();
        String sql = select;
        if (titleFilter != null) {
            sql += " WHERE LOWER(b.title) LIKE ?";
            params.add("%" + titleFilter.toLowerCase() + "%");
        }
        sql += " ORDER BY b.id LIMIT ? OFFSET ?";   // stable order, then the page
        params.add(size);
        params.add(page * size);
        return query(con, sql, params);
    }

    /** Lazy @ManyToOne, then book.getAuthor().getName() in a loop: 1 query + 1 per distinct author. */
    static List<BookView> lazyLoop(Connection con, String filter, int page, int size) throws SQLException {
        Map<Long, String> loadedAuthors = new HashMap<>();  // like the persistence context
        List<BookView> views = new ArrayList<>();
        for (Object[] b : bookPage(con, "SELECT b.id, b.title, b.author_id FROM book b", filter, page, size)) {
            long authorId = (Long) b[2];
            String name = loadedAuthors.get(authorId);
            if (name == null) {
                name = (String) query(con, "SELECT name FROM author WHERE id = ?", List.of(authorId)).get(0)[0];
                loadedAuthors.put(authorId, name);
            }
            views.add(new BookView((Long) b[0], (String) b[1], name));
        }
        return views;
    }

    /** JPQL "select b from Book b join fetch b.author": one query with a join. */
    static List<BookView> joinFetch(Connection con, String filter, int page, int size) throws SQLException {
        List<BookView> views = new ArrayList<>();
        for (Object[] r : bookPage(con,
                "SELECT b.id, b.title, a.name FROM book b JOIN author a ON a.id = b.author_id", filter, page, size)) {
            views.add(new BookView((Long) r[0], (String) r[1], (String) r[2]));
        }
        return views;
    }

    /** Batch fetching (@BatchSize): the page, then all its authors in one IN query. */
    static List<BookView> batchFetch(Connection con, String filter, int page, int size) throws SQLException {
        List<Object[]> books = bookPage(con, "SELECT b.id, b.title, b.author_id FROM book b", filter, page, size);
        List<Object> ids = books.stream().map(b -> b[2]).distinct().toList();
        Map<Long, String> names = new HashMap<>();
        if (!ids.isEmpty()) {
            String in = String.join(", ", Collections.nCopies(ids.size(), "?"));
            for (Object[] a : query(con, "SELECT id, name FROM author WHERE id IN (" + in + ")", ids)) {
                names.put((Long) a[0], (String) a[1]);
            }
        }
        return books.stream().map(b -> new BookView((Long) b[0], (String) b[1], names.get((Long) b[2]))).toList();
    }

    interface Strategy {
        List<BookView> load(Connection con, String filter, int page, int size) throws SQLException;
    }

    static void report(Connection con, String label, Strategy strategy, String filter, int page, int size)
            throws SQLException {
        statements = 0;
        List<BookView> views = strategy.load(con, filter, page, size);
        System.out.printf("  %-12s books=%-3d SQL statements=%d%n", label, views.size(), statements);
    }

    public static void main(String[] args) throws Exception {
        try (Connection con = DriverManager.getConnection("jdbc:h2:mem:library")) {
            try (Statement st = con.createStatement()) {
                st.execute("CREATE TABLE author (id BIGINT PRIMARY KEY, name VARCHAR(100) NOT NULL)");
                st.execute("CREATE TABLE book (id BIGINT PRIMARY KEY, title VARCHAR(200) NOT NULL, "
                        + "author_id BIGINT NOT NULL REFERENCES author(id))");
                st.execute("CREATE INDEX idx_book_author ON book(author_id)");  // index every foreign key
                st.execute("INSERT INTO author SELECT x, 'Author ' || x FROM SYSTEM_RANGE(1, 8)");
                st.execute("INSERT INTO book SELECT x, CASE WHEN MOD(x, 2) = 0 THEN 'Java notes ' ELSE 'Go notes ' END"
                        + " || x, MOD(x - 1, 8) + 1 FROM SYSTEM_RANGE(1, 40)");
            }
            System.out.println("page of 10:");
            report(con, "lazy loop", LoadingDemo::lazyLoop, null, 0, 10);
            report(con, "join fetch", LoadingDemo::joinFetch, null, 0, 10);
            report(con, "batch fetch", LoadingDemo::batchFetch, null, 0, 10);
            System.out.println("page of 1:");
            report(con, "lazy loop", LoadingDemo::lazyLoop, null, 0, 1);
            report(con, "join fetch", LoadingDemo::joinFetch, null, 0, 1);
            System.out.println("filter 'java', page 2 of 10:");
            report(con, "join fetch", LoadingDemo::joinFetch, "java", 1, 10);
            System.out.println(joinFetch(con, "java", 1, 10).getFirst());
        }
    }
}
```

Compile with `javac --release 21 LoadingDemo.java`, then run `java -cp h2-2.5.252.jar:. LoadingDemo` (use `;`
on Windows). Expected output:

```text
page of 10:
  lazy loop    books=10  SQL statements=9
  join fetch   books=10  SQL statements=1
  batch fetch  books=10  SQL statements=2
page of 1:
  lazy loop    books=1   SQL statements=2
  join fetch   books=1   SQL statements=1
filter 'java', page 2 of 10:
  join fetch   books=10  SQL statements=1
BookView[id=22, title=Java notes 22, author=Author 6]
```

The page of 10 books has 8 different authors, so the lazy loop needed 1 + 8 statements. The join needed 1
statement whatever the page size. The filter ran in SQL, so only matching rows left the database.

## Practice and self-review
- Change the authors to `MOD(x - 1, 2) + 1`, so that only two authors exist. How many statements does the lazy
  loop need now, and why does the persistence-context cache matter?
- Add `reviews` as a collection on `Book`. Why can't you add `join fetch b.reviews` to the paged query, and what
  would you do instead?
- In a Spring Boot project with real entities, log `org.hibernate.SQL` and write a test that fails if listing a
  page of books needs more than two statements.
- Write the domain rule for deleting an author who still has books. Which cascade setting, if any, matches it?

## References
- [Hibernate ORM documentation](https://hibernate.org/orm/documentation/)
- [Jakarta Persistence 3.2 specification](https://jakarta.ee/specifications/persistence/3.2/)
- [Spring Data JPA reference](https://docs.spring.io/spring-data/jpa/reference/)
