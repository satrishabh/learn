**Baseline:** Spring Framework 7.1.0 (the version Spring Boot 4.2.0 uses) on Java 25. Spring Framework 7 supports
JDK 17 to 25. The example uses plain Spring, without Spring Boot, so you can see what the container does on its own.
**Prerequisites:** Java classes, interfaces and generics, and building a project with Maven.

## What you will learn
- What inversion of control means, and what the Spring container does for you.
- Declare beans with `@Component` and component scanning, or with `@Bean` methods in a `@Configuration` class.
- Inject dependencies through constructors, and why the Spring team recommends that over setters and fields.
- Resolve several candidates of one type with `@Primary`, `@Qualifier`, `@Fallback` and collection injection.
- Recognise the two common start-up failures: no unique bean, and a constructor cycle.

## Inversion of control
Without a container, each class creates what it needs: `new ProgressService(new InMemoryProgressStore(), ...)`.
The class then decides which implementation it gets, and so does every test of it. With **inversion of control**,
a class only declares what it needs, usually as constructor parameters, and something outside it supplies the
objects. **Dependency injection** is that supply step.

In Spring, the "something outside" is the **IoC container**. `BeanFactory` is the basic container interface, and
`ApplicationContext` is a sub-interface that adds more, such as event publication and message resources. You give
the container configuration metadata (which classes to manage, and how to build them); it creates the objects,
called **beans**, and wires them together:

```mermaid
flowchart LR
  A["Your classes<br/>(@Component)"] --> C["ApplicationContext"]
  B["Configuration<br/>(@Configuration, @Bean, @ComponentScan)"] --> C
  C --> D["Beans created and wired:<br/>ready to use"]
```

By default each bean is a **singleton**: one shared instance per container. Other scopes come later in this topic.

## Declaring beans
- **`@Component` and scanning.** Annotate your own classes with `@Component` (or `@Service`, `@Repository`,
  `@Controller`, which are specialisations of it). `@ComponentScan` on a configuration class finds them in its
  package and the packages below it.
- **`@Bean` methods.** For classes you can't annotate, such as `java.time.Clock` or a client from a library, write
  a method in a `@Configuration` class that returns the object, and annotate it with `@Bean`.

Spring Boot's `@SpringBootApplication` brings in `@ComponentScan`, so a Boot application scans from the package of its
main class. The container underneath is the same one this lesson uses directly.

## Constructor injection
Spring can inject through constructors, setter methods or fields. The Spring Framework reference says the Spring
team "generally advocates constructor injection", and keeps setter injection for optional dependencies that have
reasonable defaults. Constructor injection has practical advantages:
- Dependencies can be `final`, and the object is never seen half-built.
- The dependencies are visible in one place, and a test can call the constructor with plain objects, no container.
- A long constructor is an honest signal that the class does too much.

If a class has a single constructor, Spring uses it, and `@Autowired` is not needed. Field injection
(`@Autowired private ProgressStore store;`) hides the dependency, rules out `final`, and needs reflection or a
container to set up a test.

## When several beans match
For each constructor parameter, the container looks for beans of that type:

```mermaid
flowchart TD
  A["Injection point of type T"] --> B{"How many beans of type T?"}
  B -->|"one"| OK["Inject it"]
  B -->|"none"| F1["Start-up fails, unless the dependency is optional"]
  B -->|"several"| Q{"@Qualifier on the injection point?"}
  Q -->|"yes"| N["Keep only the beans with that qualifier"]
  Q -->|"no"| P{"Exactly one @Primary?"}
  P -->|"yes"| OK
  P -->|"no"| NM{"A bean whose name matches the parameter name?"}
  NM -->|"yes"| OK
  NM -->|"no"| F2["NoUniqueBeanDefinitionException"]
  N --> OK
```

- **`@Primary`** marks the bean to prefer when several match a single-valued dependency.
- **`@Fallback`** (since Spring Framework 6.2) is the opposite: it marks a bean to use only when no other bean
  matches.
- **`@Qualifier("name")`** on the parameter narrows the candidates. A bean's name counts as a default qualifier, so
  `@Qualifier("auditStore")` selects the bean named `auditStore`.
- **Name matching** is the last resort: Spring compares the parameter name with the bean names. Since Spring
  Framework 6.1 this needs the `-parameters` compiler flag, so don't rely on it by accident.
- **A `List<T>`, or an array** of the type, receives every bean of that type. The order follows `@Order` or the
  `Ordered` interface, and otherwise the order the beans were registered.

## Common mistakes
- **Field injection everywhere.** Dependencies are hidden, can't be `final`, and tests need a container. Use a
  constructor.
- **Two implementations and no tie-breaker.** Adding a second implementation of an interface breaks every class
  that injects a single one. Mark one `@Primary`, or qualify the injection points.
- **Relying on parameter names.** It works in a build that passes `-parameters` and fails in one that doesn't. Use
  `@Qualifier` when the choice matters.
- **Constructor cycles.** If `A` needs `B` in its constructor and `B` needs `A`, neither can be built first, and
  the container fails with `BeanCurrentlyInCreationException`. Usually the fix is a third class holding the shared
  logic, not a setter that hides the cycle.
- **Calling `new` on a bean class.** An object you create yourself isn't managed by Spring and gets no injection.

## Worked example
A learning app saves progress and notifies the learner. One file holds the whole application; nested static
classes keep it short. `pom.xml`:

```xml
<?xml version="1.0" encoding="UTF-8"?>
<project xmlns="http://maven.apache.org/POM/4.0.0">
  <modelVersion>4.0.0</modelVersion>
  <groupId>learn</groupId>
  <artifactId>learn-ioc</artifactId>
  <version>1.0</version>
  <properties>
    <project.build.sourceEncoding>UTF-8</project.build.sourceEncoding>
    <maven.compiler.release>25</maven.compiler.release>
  </properties>
  <dependencies>
    <dependency>
      <groupId>org.springframework</groupId>
      <artifactId>spring-context</artifactId>
      <version>7.1.0</version>
    </dependency>
  </dependencies>
  <build>
    <plugins>
      <plugin>
        <groupId>org.codehaus.mojo</groupId>
        <artifactId>exec-maven-plugin</artifactId>
        <version>3.8.0</version>
        <configuration>
          <mainClass>learn.LessonApp</mainClass>
        </configuration>
      </plugin>
    </plugins>
  </build>
</project>
```

`src/main/java/learn/LessonApp.java`:

```java
package learn;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import org.springframework.beans.factory.NoUniqueBeanDefinitionException;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.context.annotation.AnnotationConfigApplicationContext;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.ComponentScan;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Primary;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;

public class LessonApp {

    interface ProgressStore { String name(); }

    interface Notifier { String send(String learner, String lesson); }

    @Component("memoryStore")
    @Primary                                   // the default when one ProgressStore is wanted
    static class InMemoryProgressStore implements ProgressStore {
        public String name() { return "in-memory"; }
    }

    @Component("auditStore")
    static class AuditedProgressStore implements ProgressStore {
        public String name() { return "audited"; }
    }

    @Component
    @Order(2)
    static class EmailNotifier implements Notifier {
        public String send(String learner, String lesson) { return "email to " + learner + ": finished " + lesson; }
    }

    @Component
    @Order(1)
    static class PushNotifier implements Notifier {
        public String send(String learner, String lesson) { return "push to " + learner + ": finished " + lesson; }
    }

    @Component
    static class ProgressService {
        private final ProgressStore store;
        private final List<Notifier> notifiers;
        private final Clock clock;

        // The only constructor, so Spring uses it without @Autowired.
        ProgressService(ProgressStore store, List<Notifier> notifiers, Clock clock) {
            this.store = store;
            this.notifiers = notifiers;
            this.clock = clock;
        }

        void complete(String learner, String lesson) {
            System.out.println("saved in " + store.name() + " at " + Instant.now(clock));
            notifiers.forEach(n -> System.out.println(n.send(learner, lesson)));
        }
    }

    @Component
    static class AuditReport {
        private final ProgressStore store;

        AuditReport(@Qualifier("auditStore") ProgressStore store) {
            this.store = store;
        }

        String source() { return store.name(); }
    }

    @Configuration
    @ComponentScan                             // finds the @Component classes in this package
    static class AppConfig {
        @Bean                                  // for a class you can't annotate, such as java.time.Clock
        Clock clock() {
            return Clock.fixed(Instant.parse("2026-12-10T09:00:00Z"), ZoneOffset.UTC);
        }
    }

    // Two classes that need each other in their constructors: not annotated, so the scan skips them.
    static class Course { Course(Enrolment enrolment) {} }

    static class Enrolment { Enrolment(Course course) {} }

    public static void main(String[] args) {
        try (var context = new AnnotationConfigApplicationContext(AppConfig.class)) {
            context.getBean(ProgressService.class).complete("asha", "Generics");
            System.out.println("audit report reads from: " + context.getBean(AuditReport.class).source());
            System.out.println("one shared ProgressService: "
                    + (context.getBean(ProgressService.class) == context.getBean(ProgressService.class)));
            try {
                context.getBean(Notifier.class);
            } catch (NoUniqueBeanDefinitionException e) {
                System.out.println("asking for one Notifier: " + e.getClass().getSimpleName()
                        + ", " + e.getNumberOfBeansFound() + " candidates");
            }
        }

        try (var cycle = new AnnotationConfigApplicationContext(Course.class, Enrolment.class)) {
            System.out.println("cycle started");
        } catch (RuntimeException e) {
            Throwable root = e;
            while (root.getCause() != null) root = root.getCause();
            System.out.println("constructor cycle: " + e.getClass().getSimpleName() + ", caused by "
                    + root.getClass().getSimpleName());
        }
    }
}
```

Run it:

```bash
mvn -q compile exec:java
```

Output (the same on JDK 25 and on JDK 21 with `-Dmaven.compiler.release=21`):

```text
saved in in-memory at 2026-12-10T09:00:00Z
push to asha: finished Generics
email to asha: finished Generics
audit report reads from: audited
one shared ProgressService: true
asking for one Notifier: NoUniqueBeanDefinitionException, 2 candidates
constructor cycle: UnsatisfiedDependencyException, caused by BeanCurrentlyInCreationException
```

What happened:
- `ProgressService` asked for one `ProgressStore`. Two beans matched, and `@Primary` chose `memoryStore`.
- `AuditReport` asked for the bean named `auditStore` with `@Qualifier`, so `@Primary` didn't apply.
- The `List<Notifier>` received both notifiers, push first because of `@Order(1)`.
- The `Clock` came from the `@Bean` method, so the time in the output is fixed.
- Asking for a single `Notifier` failed: two candidates and no tie-breaker.
- `Course` and `Enrolment` need each other in their constructors. The second context failed to start, with
  `BeanCurrentlyInCreationException` at the bottom of the cause chain. Spring also logs a warning about the failure
  on standard error, which is left out above.

## Practice and self-review
- Remove `@Primary` from `InMemoryProgressStore`, run again, and read the error. Fix it twice: once with
  `@Qualifier` on `ProgressService`'s parameter, once with `@Fallback` on `AuditedProgressStore`.
- Write a test for `ProgressService` that calls its constructor directly with a fake store and one notifier. What
  did you not need?
- Break the `Course`/`Enrolment` cycle by moving what they share into a third class that both depend on.
- Add a third `Notifier` without `@Order`. Where does it appear in the list, and why?

## References
- [Spring Framework reference: introduction to the IoC container and beans](https://docs.spring.io/spring-framework/reference/core/beans/introduction.html)
- [Dependency injection: constructor or setter, and circular dependencies](https://docs.spring.io/spring-framework/reference/core/beans/dependencies/factory-collaborators.html)
- [Using @Autowired: single constructors and collections of beans](https://docs.spring.io/spring-framework/reference/core/beans/annotation-config/autowired.html)
- [@Primary and @Fallback](https://docs.spring.io/spring-framework/reference/core/beans/annotation-config/autowired-primary.html)
- [@Qualifier and matching by name](https://docs.spring.io/spring-framework/reference/core/beans/annotation-config/autowired-qualifiers.html)
- [Bean scopes: singleton is the default](https://docs.spring.io/spring-framework/reference/core/beans/factory-scopes.html)
- [@Bean and @Configuration](https://docs.spring.io/spring-framework/reference/core/beans/java/basic-concepts.html)
- [@ComponentScan: scanning starts from the declaring class's package](https://docs.spring.io/spring-framework/docs/current/javadoc-api/org/springframework/context/annotation/ComponentScan.html)
- [Classpath scanning and stereotype annotations](https://docs.spring.io/spring-framework/reference/core/beans/classpath-scanning.html)
- [Spring Framework versions and supported JDKs](https://github.com/spring-projects/spring-framework/wiki/Spring-Framework-Versions)
