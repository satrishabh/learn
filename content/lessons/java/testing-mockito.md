**Baseline:** Java 25, JUnit 6.1.3 and Mockito 5.25.0 (the current releases, checked on 2026-12-09).
**Prerequisites:** "Testing with JUnit 6: test structure, lifecycle, assertions and parameterised tests" and "Dates
and times with java.time: instants, time zones, durations, formatting and testable clocks".

## What you will learn

- What test doubles are for, and the difference between a stub, a mock and a fake.
- Mockito basics: `mock`, `@Mock`, `when(...).thenReturn(...)`, `doThrow(...).when(...)`, `verify`, `never()`.
- Checking what was passed to a collaborator with `ArgumentCaptor`.
- Strict stubs: why Mockito's JUnit extension fails a test with a stub nobody uses.
- Setting Mockito up as a Java agent on Java 21 and later, and why (JEP 451).
- When not to mock.

Where this shows up: unit tests of services that call repositories, email senders, payment gateways and HTTP clients.
Interviews ask "what is the difference between a mock and a stub?", "how do you verify a method was called?" and "when
would you not use a mock?".

## Why test doubles

`Signup.register` saves a learner and sends a welcome email. A unit test shouldn't need a database or a mail server:
they are slow, they need setting up, and a test that fails because the mail server is down tells you nothing about
your code. So the test hands `Signup` stand-ins for its collaborators, called **test doubles**. That only works if
`Signup` receives its collaborators through its constructor instead of creating them itself, the same idea as passing
a `Clock` in the dates and times lesson.

Three kinds cover almost every test:

| Double | What it does | In the worked example |
|---|---|---|
| **Stub** | returns canned answers so the code under test can run | `when(repo.existsByEmail(...)).thenReturn(true)` |
| **Mock** | records the calls it receives, so the test can check them | `verify(mailer).send(...)` |
| **Fake** | a small working implementation, such as an in-memory map | `InMemoryUsers` |

```mermaid
flowchart TD
    accTitle: Choosing a test double
    accDescr: If a real object is fast and has no side effects, use it. Otherwise, if the test needs the collaborator to remember state across calls, write a fake. If the test only needs answers, use a stub. If the test needs to check that a call was made, such as sending an email, use a mock and verify it.
    Q0{"Is the real object fast, with no side effects?"} -->|yes| R["use the real object (a Clock, a record, a List)"]
    Q0 -->|no| Q1{"Does the test need it to remember state?"}
    Q1 -->|yes| F["fake: InMemoryUsers"]
    Q1 -->|no| Q2{"Is the call itself the result, such as sending an email?"}
    Q2 -->|yes| M["mock and verify: verify(mailer).send(...)"]
    Q2 -->|no| S["stub: when(...).thenReturn(...)"]
```

## Mockito in a JUnit 6 test

Add `mockito-junit-jupiter` (it brings `mockito-core`) with `test` scope; the worked example imports Mockito's BOM,
`org.mockito:mockito-bom`, like JUnit's. Then:

- **`@ExtendWith(MockitoExtension.class)`** on the test class: its Javadoc calls it the "Extension that initializes
  mocks and handles strict stubbings". Its `@Mock` and `@Captor` fields are ready in every test (the worked example
  uses both), and strict stubs are on (below).
- **`mock(Type.class)`** creates one inside a test. An unstubbed method that returns a value gives, in Mockito's words,
  "either null, a primitive/primitive wrapper value, or an empty collection, as appropriate".
- **Stubbing:** `when(repo.existsByEmail("meera@example.com")).thenReturn(true)`. For a `void` method, which can't sit
  inside `when(...)`, write `doThrow(new MailException("SMTP down")).when(mailer).send(any(Email.class))`.
- **Verifying:** `verify(mailer).send(...)` checks the call happened once ("times(1) is the default");
  `verify(repo, never()).save(any())` checks it never happened; `verifyNoInteractions(mailer)` checks the mock wasn't
  touched at all.
- **Argument matchers** such as `any()` and `eq(...)`: "If you are using argument matchers, all arguments have to be
  provided by matchers". `send(any(), "x")` is wrong; `send(any(), eq("x"))` is right.

Mockito's own advice on `verifyNoMoreInteractions()`: it "is not recommended to use in every test method", because
overusing it "leads to overspecified, less maintainable tests". Verify the calls that matter to the behaviour you are
testing.

## Checking what was sent: ArgumentCaptor

Mockito compares arguments with `equals`, and its Javadoc calls that "the recommended way of matching arguments". When
you want to check some fields of what was passed, capture it:

```java
verify(mailer).send(sent.capture());           // sent is an ArgumentCaptor<Email>
assertEquals("Welcome to Learn, Asha", sent.getValue().subject());
```

The Javadoc's warning: "it is recommended to use ArgumentCaptor with verification but not with stubbing".

## Strict stubs

With `MockitoExtension`, Mockito uses strict stubbing: a stub the test never uses fails the test, and so does calling a
stubbed method with different arguments. Both usually mean the test is wrong or out of date. Real output from two tests
written to break the rules:

```text
org.mockito.exceptions.misusing.UnnecessaryStubbingException: 

Unnecessary stubbings detected.
Clean & maintainable test code requires zero unnecessary code.
Following stubbings are unnecessary (click to navigate to relevant line of code):
  1. -> at com.example.SignupTest.stubNobodyUses(SignupTest.java:94)
Please remove unnecessary stubbings or use 'lenient' strictness. More info: javadoc for UnnecessaryStubbingException class.
```

```text
org.mockito.exceptions.misusing.PotentialStubbingProblem: 

Strict stubbing argument mismatch. Please check:
 - this invocation of 'existsByEmail' method:
    userRepository.existsByEmail(
    "zoya@example.com"
);
```

The second test stubbed `existsByEmail("nobody@example.com")`, but the code asked about `zoya@example.com`.
`lenient().when(...)` relaxes one stub when a test really needs it; Mockito notes that "most mocks in most tests don't
need leniency".

## Mockito on Java 21 and later

Since Mockito 5.0.0 the inline mock maker is the default. It works by instrumenting classes with a Java agent. JEP 451
(Java 21) makes the JVM "issue warnings when agents are loaded dynamically into a running JVM", to prepare for a future
release that disallows it by default. If Mockito attaches itself while the tests run, the output looks like this (real
output on JDK 25, path shortened):

```text
Mockito is currently self-attaching to enable the inline-mock-maker. This will no longer work in future releases of the JDK. Please add Mockito as an agent to your build as described in Mockito's documentation: https://javadoc.io/doc/org.mockito/mockito-core/latest/org.mockito/org/mockito/Mockito.html#0.3
WARNING: A Java agent has been loaded dynamically (.../byte-buddy-agent-1.18.17.jar)
WARNING: If a serviceability tool is in use, please run with -XX:+EnableDynamicAgentLoading to hide this warning
WARNING: If a serviceability tool is not in use, please run with -Djdk.instrument.traceUsage for more information
WARNING: Dynamic loading of agents will be disallowed by default in a future release
```

The fix from Mockito's documentation is to load `mockito-core` as an agent when the test JVM starts. In Maven, the
`maven-dependency-plugin`'s `properties` goal sets a property holding the path of each dependency's jar, and Surefire's
`argLine` passes it to `-javaagent`. Mockito's docs add that `@{argLine}` must exist, or Surefire passes the text
verbatim and the forked JVM crashes; the empty `<argLine/>` property in the worked example's `pom.xml` covers that. With
this setup, the tests run with no warnings.

## When not to mock

The Mockito wiki's guidance includes "Don't mock a type you don't own!", "Don't mock everything, it's an anti-pattern"
and "Don't mock value objects". In practice:

- **Use real objects when you can.** The worked example passes a real `Clock.fixed(...)`, not a mocked `Clock`, and
  real `User` and `Email` records.
- **Wrap what you don't own.** Instead of mocking an SMTP or HTTP client library, put a small interface of your own in
  front of it (`Mailer`) and mock that. Test the wrapper itself against the real thing in an integration test.
- **Prefer a fake for stateful collaborators.** `InMemoryUsers` lets a test register a learner and then check they
  exist, which a stub would need several canned answers for.
- **Don't verify every call.** A test that checks each internal step breaks whenever the code is refactored, even when
  the behaviour is the same.

## Common mistakes

- Mocking the class under test, or mocking value objects such as records, lists and dates.
- Mixing raw values and matchers in one call: `send(any(), "x")`.
- `when(mailer.send(...))` on a `void` method; use `doThrow`/`doNothing().when(mock)`.
- Stubs left over from an old version of the test (strict stubs catch these).
- `verifyNoMoreInteractions` in every test.
- Leaving the Java 21+ dynamic agent warning in the build output.

## Worked example

A signup service with a repository and a mailer. The tests use a fake repository, a mocked mailer, a stubbed
repository for one case, and a real fixed `Clock`. Create the files in a `signup` folder.

`pom.xml`:

```xml
<project xmlns="http://maven.apache.org/POM/4.0.0">
  <modelVersion>4.0.0</modelVersion>
  <groupId>com.example</groupId>
  <artifactId>signup</artifactId>
  <version>1.0.0</version>

  <properties>
    <maven.compiler.release>25</maven.compiler.release>
    <project.build.sourceEncoding>UTF-8</project.build.sourceEncoding>
    <argLine/>
  </properties>

  <dependencyManagement>
    <dependencies>
      <dependency>
        <groupId>org.junit</groupId>
        <artifactId>junit-bom</artifactId>
        <version>6.1.3</version>
        <type>pom</type>
        <scope>import</scope>
      </dependency>
      <dependency>
        <groupId>org.mockito</groupId>
        <artifactId>mockito-bom</artifactId>
        <version>5.25.0</version>
        <type>pom</type>
        <scope>import</scope>
      </dependency>
    </dependencies>
  </dependencyManagement>

  <dependencies>
    <dependency>
      <groupId>org.junit.jupiter</groupId>
      <artifactId>junit-jupiter</artifactId>
      <scope>test</scope>
    </dependency>
    <dependency>
      <groupId>org.mockito</groupId>
      <artifactId>mockito-junit-jupiter</artifactId>
      <scope>test</scope>
    </dependency>
  </dependencies>

  <build>
    <plugins>
      <!-- Sets the property org.mockito:mockito-core:jar to the path of Mockito's jar. -->
      <plugin>
        <artifactId>maven-dependency-plugin</artifactId>
        <version>3.11.0</version>
        <executions>
          <execution>
            <goals>
              <goal>properties</goal>
            </goals>
          </execution>
        </executions>
      </plugin>
      <!-- Loads Mockito as a Java agent at startup, as Mockito's docs recommend on Java 21 and later. -->
      <plugin>
        <artifactId>maven-surefire-plugin</artifactId>
        <version>3.6.1</version>
        <configuration>
          <argLine>@{argLine} -javaagent:${org.mockito:mockito-core:jar}</argLine>
        </configuration>
      </plugin>
    </plugins>
  </build>
</project>
```

`src/main/java/com/example/Signup.java`:

```java
package com.example;

import java.time.Clock;
import java.time.Instant;

public final class Signup {
    public record User(String email, String name, Instant joined) {}
    public record Email(String to, String subject, String body) {}
    public record Result(User user, boolean welcomeSent) {}

    public interface UserRepository {
        boolean existsByEmail(String email);
        void save(User user);
    }

    public interface Mailer {
        void send(Email email);              // throws MailException when the mail server is down
    }

    public static final class MailException extends RuntimeException {
        public MailException(String message) { super(message); }
    }

    public static final class EmailTaken extends RuntimeException {
        public EmailTaken(String email) { super("already registered: " + email); }
    }

    private final UserRepository users;
    private final Mailer mailer;
    private final Clock clock;

    public Signup(UserRepository users, Mailer mailer, Clock clock) {
        this.users = users;
        this.mailer = mailer;
        this.clock = clock;
    }

    /** Registers a learner and sends a welcome email. A failed email doesn't undo the signup. */
    public Result register(String email, String name) {
        String normalized = email.strip().toLowerCase();
        if (users.existsByEmail(normalized)) throw new EmailTaken(normalized);
        User user = new User(normalized, name.strip(), Instant.now(clock));
        users.save(user);
        try {
            mailer.send(new Email(normalized, "Welcome to Learn, " + user.name(), "Your first lesson is waiting."));
            return new Result(user, true);
        } catch (MailException e) {
            return new Result(user, false);
        }
    }
}
```

`src/test/java/com/example/SignupTest.java`:

```java
package com.example;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import com.example.Signup.Email;
import com.example.Signup.EmailTaken;
import com.example.Signup.MailException;
import com.example.Signup.Mailer;
import com.example.Signup.User;
import com.example.Signup.UserRepository;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.HashMap;
import java.util.Map;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Captor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class SignupTest {
    // A fake: a small working implementation, kept in memory.
    static final class InMemoryUsers implements UserRepository {
        final Map<String, User> byEmail = new HashMap<>();
        public boolean existsByEmail(String email) { return byEmail.containsKey(email); }
        public void save(User user) { byEmail.put(user.email(), user); }
    }

    static final Instant NOW = Instant.parse("2026-12-09T10:00:00Z");

    @Mock Mailer mailer;                         // a mock: records calls so the test can verify them
    @Captor ArgumentCaptor<Email> sent;

    InMemoryUsers users;
    Signup signup;

    @BeforeEach
    void setUp() {
        users = new InMemoryUsers();
        signup = new Signup(users, mailer, Clock.fixed(NOW, ZoneOffset.UTC));   // a real Clock, not a mock
    }

    @Test
    void savesTheLearnerAndSendsOneWelcomeEmail() {
        var result = signup.register("  Asha@Example.com ", "Asha ");

        assertEquals(new User("asha@example.com", "Asha", NOW), users.byEmail.get("asha@example.com"));
        assertTrue(result.welcomeSent());
        verify(mailer).send(sent.capture());                 // exactly once, by default
        assertEquals("asha@example.com", sent.getValue().to());
        assertEquals("Welcome to Learn, Asha", sent.getValue().subject());
    }

    @Test
    void aMailFailureDoesNotUndoTheSignup() {
        doThrow(new MailException("SMTP down")).when(mailer).send(any(Email.class));

        var result = signup.register("ravi@example.com", "Ravi");

        assertFalse(result.welcomeSent());
        assertTrue(users.existsByEmail("ravi@example.com"));
    }

    @Test
    void aTakenEmailIsRejectedBeforeAnythingIsSaved() {
        UserRepository repo = mock(UserRepository.class);    // a stub: canned answer for one question
        when(repo.existsByEmail("meera@example.com")).thenReturn(true);
        Signup withStub = new Signup(repo, mailer, Clock.fixed(NOW, ZoneOffset.UTC));

        var e = assertThrows(EmailTaken.class, () -> withStub.register("Meera@example.com", "Meera"));

        assertEquals("already registered: meera@example.com", e.getMessage());
        verify(repo, never()).save(any());
        verifyNoInteractions(mailer);
    }
}
```

From the `signup` folder, run `mvn test`. The lines near the end (JDK 25), with no agent warning above them:

```text
[INFO] Tests run: 3, Failures: 0, Errors: 0, Skipped: 0
[INFO] 
[INFO] BUILD SUCCESS
```

What to notice:

- `savesTheLearnerAndSendsOneWelcomeEmail` checks state in the fake and the captured email, not the order of calls.
- `aMailFailureDoesNotUndoTheSignup` makes the mock throw, to test the error path without a broken mail server.
- `aTakenEmailIsRejectedBeforeAnythingIsSaved` stubs one answer and verifies that nothing was saved or sent.

## Practice and self-review

1. Remove `verify(mailer).send(sent.capture())` and change the subject in `Signup`. Does any test still fail?
2. Make `Signup` send the email before saving. Which test catches the problem, and how would you test that a failed
   save sends no email?
3. Replace `InMemoryUsers` with a mocked `UserRepository` in the first test. How many stubs and verifications does it
   need now?
4. The Practice room exercise for this lesson asks you to test a reminder service with a fake, a mock and a captor.

Self-review: can you explain when you would choose a fake over a mock?

## References

- [Mockito 5.25.0 Javadoc: stubbing, verification, argument matchers, verifyNoMoreInteractions warning, strict stubbing, lenient, the inline mock maker default since 5.0.0, Java agent setup for Java 21+](https://javadoc.io/static/org.mockito/mockito-core/5.25.0/org.mockito/org/mockito/Mockito.html)
- [MockitoExtension (mockito-junit-jupiter Javadoc, 5.23.0, the latest generated on javadoc.io): initializes mocks and handles strict stubbings](https://javadoc.io/static/org.mockito/mockito-junit-jupiter/5.23.0/org.mockito.junit.jupiter/org/mockito/junit/jupiter/MockitoExtension.html)
- [ArgumentCaptor (Mockito 5.25.0): use with verification, not stubbing](https://javadoc.io/static/org.mockito/mockito-core/5.25.0/org.mockito/org/mockito/ArgumentCaptor.html)
- [Mockito 5.0.0 release notes: the default mock maker becomes mockito-inline](https://github.com/mockito/mockito/releases/tag/v5.0.0)
- [Mockito releases on GitHub (5.25.0)](https://github.com/mockito/mockito/releases)
- [Mockito wiki: How to write good tests (don't mock types you don't own, value objects or everything)](https://github.com/mockito/mockito/wiki/How-to-write-good-tests)
- [JEP 451: Prepare to Disallow the Dynamic Loading of Agents (Java 21)](https://openjdk.org/jeps/451)
- [JUnit User Guide 6.1.3: extensions and build support](https://docs.junit.org/6.1.3/running-tests/build-support.html)
- [Maven Dependency Plugin: the properties goal](https://maven.apache.org/plugins/maven-dependency-plugin/properties-mojo.html)
- [Maven Surefire Plugin (3.6.1)](https://maven.apache.org/surefire/maven-surefire-plugin/)
