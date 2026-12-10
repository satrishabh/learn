**Baseline:** Spring Framework 7.1.0 with `jakarta.annotation-api` 3.0.0 (the version Spring Boot 4.2.0 uses) on
Java 25, without Spring Boot.
**Prerequisites:** "The IoC container and dependency injection" and "Proxies, AOP and why self-invocation skips
them" in this topic.

## What you will learn
- The steps a bean goes through, from constructor to shutdown, and where your callbacks run.
- Choose between `@PostConstruct`, `InitializingBean` and an init method, and their shutdown counterparts.
- The singleton and prototype scopes, and how to get a fresh prototype from a singleton.
- Publish and listen to application events, and know that listeners run synchronously by default.

## The lifecycle of a bean
For a singleton, the container creates the bean when the context starts, and destroys it when the context
closes:

```mermaid
flowchart TD
  A["Constructor, with constructor injection"] --> B["Setter and field injection, Aware callbacks"]
  B --> C["BeanPostProcessor: before initialisation"]
  C --> D["Init callbacks: @PostConstruct, then afterPropertiesSet, then the init method"]
  D --> E["BeanPostProcessor: after initialisation (where AOP proxies are created)"]
  E --> F["Ready: in use until the context closes"]
  F --> G["Destroy callbacks: @PreDestroy, then destroy, then the destroy method"]
```

A **`BeanPostProcessor`** is a bean that sees every other bean before and after its init callbacks. Spring uses
them for its own features: the reference notes that AOP auto-proxying is implemented as a `BeanPostProcessor`,
and that a target bean is fully created first and then the proxy is applied. So inside `@PostConstruct` you are
working with the target, not the proxy, and calls there don't pass through any advice.

## Init and destroy callbacks
Three ways to run code after injection, and three to run code at shutdown:

| When | Annotation | Spring interface | In the bean definition |
|---|---|---|---|
| After injection | `@PostConstruct` | `InitializingBean.afterPropertiesSet()` | `@Bean(initMethod = "...")` |
| At shutdown | `@PreDestroy` | `DisposableBean.destroy()` | `@Bean(destroyMethod = "...")` |

If a bean uses several, Spring runs them in the order of the table's columns: the annotation, then the interface
method, then the method named in the definition. The reference recommends against the two interfaces, because
they "unnecessarily" couple the code to Spring; use `@PostConstruct` and `@PreDestroy`, or the `@Bean`
attributes for classes you can't change.

`@PostConstruct` and `@PreDestroy` are `jakarta.annotation` annotations. The reference says to add the
`jakarta.annotation-api` artifact from Maven Central to the class path if it isn't already there.

Use init callbacks for work that needs the injected dependencies, such as checking configuration or warming a
cache, not in the constructor. Destroy callbacks are for releasing resources: closing pools, flushing buffers.

## Scopes
- **singleton** (the default): one instance per container.
- **prototype**: a new instance each time the bean is requested. Spring initialises prototypes, but the reference
  says it does not manage their complete lifecycle: configured destruction callbacks are not called. Whoever asks
  for a prototype is responsible for cleaning it up.
- **request**, **session**, **application** and **websocket** exist only in a web-aware `ApplicationContext`. Used
  with a plain context, they fail with an `IllegalStateException` about an unknown scope.

**A prototype inside a singleton.** Dependencies are resolved when the singleton is created, so a prototype
injected into a singleton's constructor is created once and kept: "the sole instance that is ever supplied to the
singleton-scoped bean", in the reference's words. To get a new instance each time, inject `ObjectFactory<T>` or
`ObjectProvider<T>` and call `getObject()` when you need one. `ObjectProvider` also has `getIfAvailable()` and
`getIfUnique()` for optional beans.

## Application events
Beans can tell each other that something happened without depending on each other. Since Spring 4.2 any object
can be an event, not just a subclass of `ApplicationEvent`:
- **Publish** with an `ApplicationEventPublisher` (the `ApplicationContext` is one, and you can inject it):
  `events.publishEvent(new QuizStarted("asha", 2))`.
- **Listen** with `@EventListener` on a method of a bean. The parameter type selects the events.
- **Order** listeners with `@Order`.
- A listener can return an event, or a collection of events, to publish them in turn.

By default listeners run **synchronously**: the reference says `publishEvent()` "blocks until all listeners have
finished processing the event". They run on the publisher's thread, and an exception in a listener reaches the
publisher. You can make a listener asynchronous with Spring's `@Async` support, but then its exceptions don't
reach the caller, it can't publish an event by returning one, and thread-locals aren't carried over by default.

The container publishes its own events, such as `ContextRefreshedEvent` when the context is initialised or
refreshed and `ContextClosedEvent` when it is closed.

**Events and transactions.** `@TransactionalEventListener` binds a listener to a transaction phase, after commit by
default. If no transaction is running, the reference says the listener is not called at all.

## Common mistakes
- **Work in the constructor that needs injected fields or setters.** They aren't set yet. Use `@PostConstruct`,
  or constructor injection so everything arrives together.
- **Expecting advice or `@Transactional` inside `@PostConstruct`.** The proxy is created after the init
  callbacks.
- **Injecting a prototype into a singleton and expecting a new one each time.** You get one. Use
  `ObjectProvider<T>.getObject()`.
- **Relying on `@PreDestroy` for prototypes.** Spring doesn't call it. Clean them up yourself.
- **Slow work in a synchronous listener.** The publisher waits for it. Keep listeners short, or make them
  asynchronous knowing what that costs.
- **A lazy bean with `@EventListener` methods.** The reference warns that the context honours the lazy flag and
  doesn't register its listener methods.

## Worked example
A quiz feature: a cache with every lifecycle callback, a prototype `QuizAttempt` per attempt, and two listeners for
a `QuizStarted` event. Use the `pom.xml` from "The IoC container and dependency injection" with `artifactId`
`learn-lifecycle`, and add:

```xml
<dependency>
  <groupId>jakarta.annotation</groupId>
  <artifactId>jakarta.annotation-api</artifactId>
  <version>3.0.0</version>
</dependency>
```

`src/main/java/learn/LessonApp.java`:

```java
package learn;

import jakarta.annotation.PostConstruct;
import jakarta.annotation.PreDestroy;
import java.util.concurrent.atomic.AtomicInteger;
import org.springframework.beans.factory.DisposableBean;
import org.springframework.beans.factory.InitializingBean;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.context.annotation.AnnotationConfigApplicationContext;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Scope;
import org.springframework.context.event.ContextClosedEvent;
import org.springframework.context.event.ContextRefreshedEvent;
import org.springframework.context.event.EventListener;
import org.springframework.core.annotation.Order;

public class LessonApp {

    /** Every lifecycle callback, in the order Spring calls them. */
    static class LessonCache implements InitializingBean, DisposableBean {
        LessonCache() { System.out.println("1 constructor"); }

        @PostConstruct void postConstruct() { System.out.println("2 @PostConstruct"); }
        public void afterPropertiesSet() { System.out.println("3 afterPropertiesSet"); }
        void warmUp() { System.out.println("4 initMethod"); }

        @PreDestroy void preDestroy() { System.out.println("closing: @PreDestroy"); }
        public void destroy() { System.out.println("closing: DisposableBean.destroy"); }
        void flush() { System.out.println("closing: destroyMethod"); }
    }

    static final AtomicInteger attempts = new AtomicInteger();

    /** A new one for each quiz attempt. */
    static class QuizAttempt {
        final int number = attempts.incrementAndGet();
        @PreDestroy void end() { System.out.println("attempt " + number + ": @PreDestroy"); }
    }

    static class QuizService {
        private final QuizAttempt injectedOnce;
        private final ObjectProvider<QuizAttempt> attempts;

        QuizService(QuizAttempt injectedOnce, ObjectProvider<QuizAttempt> attempts) {
            this.injectedOnce = injectedOnce;
            this.attempts = attempts;
        }

        void start(String learner, ApplicationEventPublisher events) {
            QuizAttempt attempt = attempts.getObject();          // a new prototype every time
            System.out.println(learner + " gets attempt " + attempt.number
                    + " (the injected one is still " + injectedOnce.number + ")");
            events.publishEvent(new QuizStarted(learner, attempt.number));
            System.out.println("publishEvent returned for " + learner);
        }
    }

    record QuizStarted(String learner, int attempt) {}           // any object can be an event

    static class Listeners {
        @EventListener
        @Order(1)
        void audit(QuizStarted e) {
            System.out.println("  audit on " + Thread.currentThread().getName() + ": " + e);
        }

        @EventListener
        @Order(2)
        void streak(QuizStarted e) { System.out.println("  streak updated for " + e.learner()); }

        @EventListener
        void ready(ContextRefreshedEvent e) { System.out.println("context refreshed"); }

        @EventListener
        void closing(ContextClosedEvent e) { System.out.println("context closing"); }
    }

    @Configuration
    static class AppConfig {
        @Bean(initMethod = "warmUp", destroyMethod = "flush")
        LessonCache lessonCache() { return new LessonCache(); }

        @Bean
        @Scope("prototype")
        QuizAttempt quizAttempt() { return new QuizAttempt(); }

        @Bean
        QuizService quizService(QuizAttempt attempt, ObjectProvider<QuizAttempt> attempts) {
            return new QuizService(attempt, attempts);
        }

        @Bean Listeners listeners() { return new Listeners(); }
    }

    public static void main(String[] args) {
        try (var context = new AnnotationConfigApplicationContext(AppConfig.class)) {
            QuizService quizzes = context.getBean(QuizService.class);
            quizzes.start("asha", context);
            quizzes.start("ravi", context);
            System.out.println("same singleton: " + (context.getBean(LessonCache.class) == context.getBean(LessonCache.class)));
            System.out.println("closing the context");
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
1 constructor
2 @PostConstruct
3 afterPropertiesSet
4 initMethod
context refreshed
asha gets attempt 2 (the injected one is still 1)
  audit on learn.LessonApp.main(): QuizStarted[learner=asha, attempt=2]
  streak updated for asha
publishEvent returned for asha
ravi gets attempt 3 (the injected one is still 1)
  audit on learn.LessonApp.main(): QuizStarted[learner=ravi, attempt=3]
  streak updated for ravi
publishEvent returned for ravi
same singleton: true
closing the context
context closing
closing: @PreDestroy
closing: DisposableBean.destroy
closing: destroyMethod
```

What happened:
- The init callbacks ran in the documented order, after the constructor; the destroy callbacks ran in the same
  order when the context closed.
- `QuizService` received attempt 1 through its constructor and kept it. Each `getObject()` created a new one: 2,
  then 3.
- No `attempt N: @PreDestroy` line appears: Spring doesn't destroy prototypes.
- Both listeners ran on the publishing thread (`exec:java` names it after the main class) and in `@Order` order,
  before `publishEvent` returned.
- The container's own `ContextRefreshedEvent` and `ContextClosedEvent` reached the `Listeners` bean too.

## Practice and self-review
- Add a `BeanPostProcessor` bean that prints the bean name in both of its methods. Where do its lines appear
  relative to `@PostConstruct`?
- Make the `streak` listener throw an exception. What does `start` see, and what happens to the rest of the
  method?
- Change `QuizAttempt` to the default singleton scope. Predict the output, then run it.
- Change `streak` to return a new `StreakUpdated` event, and add a listener for it. In which order do the lines
  print?

## References
- [Spring Framework reference: lifecycle callbacks and their order](https://docs.spring.io/spring-framework/reference/core/beans/factory-nature.html)
- [@PostConstruct and @PreDestroy](https://docs.spring.io/spring-framework/reference/core/beans/annotation-config/postconstruct-and-predestroy-annotations.html)
- [Bean scopes, prototypes inside singletons, ObjectProvider](https://docs.spring.io/spring-framework/reference/core/beans/factory-scopes.html)
- [Container extension points: BeanPostProcessor](https://docs.spring.io/spring-framework/reference/core/beans/factory-extension.html)
- [BeanFactory: the standard initialisation and shutdown order](https://docs.spring.io/spring-framework/docs/current/javadoc-api/org/springframework/beans/factory/BeanFactory.html)
- [ApplicationContext: standard and custom events, @EventListener, asynchronous listeners](https://docs.spring.io/spring-framework/reference/core/beans/context-introduction.html)
- [Transaction-bound events: @TransactionalEventListener](https://docs.spring.io/spring-framework/reference/data-access/transaction/event.html)
- [jakarta.annotation-api versions on Maven Central](https://repo1.maven.org/maven2/jakarta/annotation/jakarta.annotation-api/)
