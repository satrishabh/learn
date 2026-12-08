**Baseline:** Java 21 with JDBC 4.3; the example uses the H2 2.5 database in memory. **Prerequisites:** "OOP,
generics and concurrent work", "Collections and stream processing lab", and basic SQL (`SELECT`, `UPDATE`,
`WHERE`).

## What you will learn
You will query a database safely with JDBC, make a money transfer succeed or fail as one unit, keep it correct
when many transfers run at once, and learn what connection pools, batches and indexes change.

## Connections, statements and parameters
JDBC is the standard Java API for relational databases. Every framework in this track, including Hibernate and
Spring Data, uses it underneath. The core types are `Connection`, `PreparedStatement` and `ResultSet`.

- **Always use `PreparedStatement` with `?` placeholders** for values. The driver sends the value separately from
  the SQL text, so input such as `asha' OR '1'='1` stays a string and can't change the query. Building SQL by
  string concatenation is how SQL injection happens.
- **Close everything with try-with-resources.** Each of the three types holds database or driver resources.
  Resources close in reverse order, even when an exception is thrown.
- Use `BigDecimal` and a `DECIMAL` column for money, never `double`.

## Transactions: all or nothing
A connection starts in **auto-commit** mode: each statement is its own transaction. A transfer is two updates, and
a crash between them would destroy money. So:

1. `con.setAutoCommit(false)` starts a transaction that spans several statements.
2. Run the statements. Check each update count, because an `UPDATE` that matches no row is not an error in SQL.
3. `con.commit()` makes all of them permanent at once.
4. On any failure, `con.rollback()` undoes all of them. If the rollback fails too, attach that error with
   `addSuppressed` and rethrow the original, which explains what really went wrong.
5. In `finally`, restore auto-commit, so the next user of the connection doesn't inherit an open transaction.

## Correct under concurrency
The classic bug is **read, compute in Java, write back**: two requests both read a balance of 100, both subtract
10, and both write 90. One withdrawal is lost. Two fixes:

- **A conditional update:** `UPDATE account SET balance = balance - ? WHERE id = ? AND balance >= ?`. The
  database reads and writes the row in one step while holding a row lock, and an update count of 0 means
  "insufficient funds". The worked example uses this.
- **Lock the row first** with `SELECT ... FOR UPDATE`, then update it in the same transaction. Use this when the
  rule needs several reads.

Add database constraints as a last line of defence, such as `CHECK (balance >= 0)`. Isolation levels (`READ
COMMITTED` is the default in H2 and PostgreSQL) decide what concurrent transactions can see. Raising the level
costs throughput, so prefer a targeted lock or a conditional update.

## Pools, batches, procedures and indexes
- **Connection pools.** Opening a connection is slow, so applications borrow one from a pool such as HikariCP,
  which Spring Boot uses by default. Hold it for as short a time as possible, and never across a remote call.
  `close()` returns it to the pool rather than closing it.
- **Batches.** `addBatch()` then `executeBatch()` sends many inserts in one round trip. It saves time, but a batch
  is not a transaction: wrap it in one when it must be all or nothing.
- **Stored procedures** are called with `CallableStatement` and `{call name(?, ?)}`.
- **Indexes** speed up reads on the indexed columns, and cost space and some time on every write. Check that a
  query uses one with `EXPLAIN` on realistic data volumes, not on ten test rows.
- **Pagination** needs a stable, unique order, such as `ORDER BY created_at, id`. Paging by `OFFSET` skips or
  repeats rows when rows are inserted meanwhile. Keyset paging (`WHERE (created_at, id) > (?, ?)`) does not.

## Worked example
Download `h2-2.5.252.jar` from Maven Central (`com.h2database:h2:2.5.252`) and check it against the published
`.sha1` file. Save this as `TransferDemo.java`.

```java
import java.math.BigDecimal;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

public class TransferDemo {
    static final String URL = "jdbc:h2:mem:bank;DB_CLOSE_DELAY=-1"; // in-memory, kept until the JVM exits

    static Connection connect() throws SQLException {
        return DriverManager.getConnection(URL, "sa", "");
    }

    /** Debit and credit succeed or fail together. */
    static void transfer(Connection con, long from, long to, BigDecimal amount, boolean crashMidway)
            throws SQLException {
        if (amount.signum() <= 0) throw new IllegalArgumentException("amount must be positive");
        con.setAutoCommit(false);
        try (PreparedStatement debit = con.prepareStatement(
                     "UPDATE account SET balance = balance - ? WHERE id = ? AND balance >= ?");
             PreparedStatement credit = con.prepareStatement(
                     "UPDATE account SET balance = balance + ? WHERE id = ?")) {
            debit.setBigDecimal(1, amount);
            debit.setLong(2, from);
            debit.setBigDecimal(3, amount);
            if (debit.executeUpdate() != 1) {
                throw new IllegalStateException("account " + from + " missing or balance too low");
            }
            if (crashMidway) throw new IllegalStateException("simulated failure after the debit");
            credit.setBigDecimal(1, amount);
            credit.setLong(2, to);
            if (credit.executeUpdate() != 1) throw new IllegalStateException("account " + to + " missing");
            con.commit();
        } catch (SQLException | RuntimeException e) {
            try {
                con.rollback();
            } catch (SQLException rollbackFailure) {
                e.addSuppressed(rollbackFailure); // keep the original failure as the main error
            }
            throw e;
        } finally {
            con.setAutoCommit(true); // never hand a connection back mid-transaction
        }
    }

    static String balances(Connection con) throws SQLException {
        var sb = new StringBuilder();
        try (Statement st = con.createStatement();
             ResultSet rs = st.executeQuery("SELECT owner, balance FROM account ORDER BY id")) {
            while (rs.next()) sb.append(rs.getString("owner")).append('=').append(rs.getBigDecimal("balance")).append(' ');
        }
        return sb.toString().trim();
    }

    static void attempt(Connection con, String label, long from, long to, String amount, boolean crash) {
        try {
            transfer(con, from, to, new BigDecimal(amount), crash);
            System.out.println(label + ": committed");
        } catch (SQLException | RuntimeException e) {
            System.out.println(label + ": rolled back (" + e.getMessage() + ")");
        }
    }

    public static void main(String[] args) throws Exception {
        try (Connection con = connect()) {
            try (Statement st = con.createStatement()) {
                st.execute("CREATE TABLE account (id BIGINT PRIMARY KEY, owner VARCHAR(50) NOT NULL, "
                        + "balance DECIMAL(12,2) NOT NULL CHECK (balance >= 0))");
            }
            try (PreparedStatement insert = con.prepareStatement("INSERT INTO account VALUES (?, ?, ?)")) {
                String[] owners = {"asha", "ravi", "meera"};
                for (int i = 0; i < owners.length; i++) {
                    insert.setLong(1, i + 1);
                    insert.setString(2, owners[i]);
                    insert.setBigDecimal(3, new BigDecimal("100.00"));
                    insert.addBatch();                  // one round trip for all rows
                }
                insert.executeBatch();
            }
            System.out.println("start:  " + balances(con));

            attempt(con, "asha -> ravi 30", 1, 2, "30.00", false);
            attempt(con, "asha -> ravi 50, crash", 1, 2, "50.00", true);
            attempt(con, "asha -> ravi 500", 1, 2, "500.00", false);
            attempt(con, "asha -> nobody 10", 1, 99, "10.00", false);
            System.out.println("after:  " + balances(con));

            // 20 concurrent transfers of 10.00 out of meera's 100.00, each on its own connection.
            List<Future<Boolean>> results = new ArrayList<>();
            try (var executor = Executors.newFixedThreadPool(8)) {
                for (int i = 0; i < 20; i++) {
                    results.add(executor.submit(() -> {
                        try (Connection c = connect()) {
                            transfer(c, 3, 2, new BigDecimal("10.00"), false);
                            return true;
                        } catch (IllegalStateException e) {
                            return false;
                        }
                    }));
                }
            }
            int ok = 0;
            for (Future<Boolean> r : results) if (r.get()) ok++;
            System.out.println("concurrent: " + ok + " of 20 committed");
            System.out.println("final:  " + balances(con));

            String typed = "asha' OR '1'='1";                    // hostile input
            try (Statement st = con.createStatement();
                 ResultSet rs = st.executeQuery("SELECT COUNT(*) FROM account WHERE owner = '" + typed + "'")) {
                rs.next();
                System.out.println("concatenated SQL matched " + rs.getInt(1) + " rows");
            }
            try (PreparedStatement ps = con.prepareStatement("SELECT COUNT(*) FROM account WHERE owner = ?")) {
                ps.setString(1, typed);
                try (ResultSet rs = ps.executeQuery()) {
                    rs.next();
                    System.out.println("parameterised SQL matched " + rs.getInt(1) + " rows");
                }
            }
        }
    }
}
```

Compile with `javac --release 21 TransferDemo.java`. JDBC is part of the JDK, so H2 is needed only at run time:
`java -cp h2-2.5.252.jar:. TransferDemo` (on Windows, use `;` instead of `:`). Expected output:

```text
start:  asha=100.00 ravi=100.00 meera=100.00
asha -> ravi 30: committed
asha -> ravi 50, crash: rolled back (simulated failure after the debit)
asha -> ravi 500: rolled back (account 1 missing or balance too low)
asha -> nobody 10: rolled back (account 99 missing)
after:  asha=70.00 ravi=130.00 meera=100.00
concurrent: 10 of 20 committed
final:  asha=70.00 ravi=230.00 meera=0.00
concatenated SQL matched 3 rows
parameterised SQL matched 0 rows
```

The crash and the missing account both happened **after** asha's debit had run, yet her balance shows only the
first transfer. Of 20 concurrent transfers, exactly 10 fitted into meera's 100.00, and her balance never went
below zero.

## Practice and self-review
- Remove `con.rollback()` from the `catch` block. What does the `after` line show now? Read the Javadoc of
  `Connection.setAutoCommit` to find which line committed the half-finished transfers.
- Rewrite the debit as `SELECT balance`, a check in Java, then `UPDATE ... SET balance = ?`. Run the concurrent
  part several times. What can go wrong, and how does `SELECT ... FOR UPDATE` fix it?
- Add a `transfer_log` table and insert one row per transfer inside the same transaction. Show that a failed
  transfer leaves no log row.
- Add 10,000 accounts with a batch, then compare `EXPLAIN SELECT * FROM account WHERE owner = 'asha'` before and
  after `CREATE INDEX idx_account_owner ON account(owner)`.
- In one sentence each: what is the difference between a batch and a transaction, and between a pool's
  `close()` and a real close?

## References
- [JDBC basics tutorial](https://docs.oracle.com/javase/tutorial/jdbc/basics/index.html)
- [`java.sql` package (Java 21 API)](https://docs.oracle.com/en/java/javase/21/docs/api/java.sql/java/sql/package-summary.html)
- [H2 database features and connection URLs](https://h2database.com/html/features.html)
- [OWASP SQL injection prevention cheat sheet](https://cheatsheetseries.owasp.org/cheatsheets/SQL_Injection_Prevention_Cheat_Sheet.html)
