**Baseline:** Spring Framework 7.1 (inside Spring Boot 4.2.0), Java 21. **Who this is for:** Java developers facing a Spring round, after the Java Interviews track, step 11 (*Spring and Spring Boot: proxies, transactions and JPA*). That lesson covers constructor injection, `@Qualifier`, self-invocation and rollback rules; this one goes underneath them.

## What the container actually does

The `ApplicationContext` works in two phases. First it reads **bean definitions**: recipes from component
scanning, `@Bean` methods and imports. `BeanFactoryPostProcessor`s may change those recipes before any bean
exists; that is how `${...}` placeholders get resolved. Then it **creates singletons** eagerly: it calls the
constructor, injects dependencies, runs the initialisation callbacks and passes each bean through every
`BeanPostProcessor`. A post-processor may return a different object, and that is where AOP proxies come from.

So whatever the container injects may be a proxy, not your class. That is why `@Transactional`, `@Async` and
`@Cacheable` only work on calls that arrive through the injected reference.

Initialisation callbacks run as `@PostConstruct`, then `afterPropertiesSet()`, then a custom `initMethod`;
destruction mirrors that. The container never calls destruction callbacks on **prototype** beans.

## Starter questions

**Q: What are inversion of control and dependency injection?**
Inversion of control means the framework, not your code, creates objects and controls their life cycle.
Dependency injection is how Spring does it: a class declares what it needs, usually as constructor parameters,
and the container supplies matching beans. Tests can then pass in a fake through the constructor.

**Q: What is the difference between a `BeanFactory` and an `ApplicationContext`?**
`BeanFactory` is the core contract: get a bean by name or type. `ApplicationContext` extends it and adds what
applications need: eager creation of singletons, event publishing, message sources, resource loading,
environment and profiles, and automatic registration of post-processors. You almost always use an
`ApplicationContext`. Spring Boot creates one for you in `SpringApplication.run`.

**Q: Which bean scopes exist?**
`singleton` (the default: one instance per container), `prototype` (a new instance on every lookup or injection),
and in web applications `request`, `session`, `application` and `websocket`. A singleton is not a JVM-wide
singleton; two contexts mean two instances. It is shared by every thread, so keep it stateless.

## Beginner questions

**Q: Two beans implement `PaymentGateway`. How does Spring choose one to inject?**
By type first. A `@Qualifier("stripe")` on the injection point narrows the candidates. If several remain, Spring
prefers the one marked `@Primary`, and failing that, the one whose bean name matches the parameter name. If
nothing decides, start-up fails with `NoUniqueBeanDefinitionException`. Spring Framework 6.2 added `@Fallback`, the opposite of `@Primary`: a
bean that is used only when no other candidate exists. Inject `List<PaymentGateway>` or
`Map<String, PaymentGateway>` when you want all of them, for example for a strategy pattern.

**Q: You inject a prototype bean into a singleton. What do you get?**
One instance, created when the singleton was built, and reused for ever. Injection happens once. To get a fresh
instance per use, inject `ObjectProvider<T>` and call `getObject()`, use an `@Lookup` method, or rethink whether
the object should be a bean at all: often a plain `new` is clearer. The worked example shows both behaviours.

**Q: How do application events work, and are listeners asynchronous?**
`publishEvent(object)` calls every matching `@EventListener` method. By default this is **synchronous, on the
publisher's thread**, and an exception in a listener propagates to the publisher. Add `@Async` (with
`@EnableAsync`) to run a listener on another thread. Use `@TransactionalEventListener`, whose default phase is
`AFTER_COMMIT`, when a side effect such as an email must happen only if the transaction commits.

## Intermediate questions

**Q: What is the difference between full `@Configuration` and lite mode?**
In full mode (`proxyBeanMethods = true`, the default) Spring subclasses the class with CGLIB, so `clock()` called
from another method returns the singleton bean, not a new object. With `proxyBeanMethods = false`, or with `@Bean`
methods on a plain `@Component`, there is no subclass, and a direct call is just a Java call that creates a new
object. Lite mode starts faster and suits native images; Spring Boot's own auto-configurations use it. The rule
in lite mode: get collaborators as `@Bean` method parameters, never by calling another `@Bean` method.

**Q: JDK dynamic proxy or CGLIB: which does Spring use, and why does it matter?**
A JDK proxy implements the bean's interfaces, so it can only be injected as an interface type. CGLIB creates a
subclass, so it works without interfaces but can't override `final` classes or `final` methods. Plain Spring
Framework uses a JDK proxy when the bean has interfaces. Spring Boot sets `spring.aop.proxy-target-class=true`, so
it uses CGLIB by default. The visible trap: a `final` method on a CGLIB-proxied bean runs without its advice, and
inside it the proxy's own fields are empty.

**Q: What does Spring do about circular dependencies?**
Constructor cycles can never be resolved. Field and setter cycles once worked through early references to
half-built singletons, but Spring Boot 2.6 and later refuse them by default
(`spring.main.allow-circular-references=false`). The right fix is design: extract the shared logic into a
third bean or publish an event. `@Lazy` on one injection point inserts a proxy and breaks the cycle, but it only
hides the coupling.

**Q: What is the difference between a `BeanPostProcessor` and a `BeanFactoryPostProcessor`?**
A `BeanFactoryPostProcessor` runs once, before beans are created, and changes **definitions**: for example
`PropertySourcesPlaceholderConfigurer`. A `BeanPostProcessor` runs for **every bean instance**, before and after
its initialisation callbacks, and may wrap or replace it. `@Autowired`, `@PostConstruct` support, `@Async` and AOP
auto-proxying are all implemented as bean post-processors, which is why the framework feels like magic but isn't.

## Final-round questions

**Q: A `@Configuration` class has a `@Bean` method returning a `BeanFactoryPostProcessor`, and now its `@Value` fields are null. Why?**
To run the post-processor before any other bean, Spring must create the configuration class that declares it,
very early, before the post-processors that process `@Value` and `@Autowired` are registered. So that class is
created without injection, and Spring logs a message saying so. Make the method `static`: then Spring can
call it without creating the configuration class.

**Q: You need to register a variable number of beans, one per tenant read from configuration. How?**
Not with `@Bean`, which declares a fixed set. Spring Framework 7 added the `BeanRegistrar` contract: a class
whose `register(BeanRegistry, Environment)` method registers beans programmatically, imported with
`@Import`. Before 7, the tool was a `BeanDefinitionRegistryPostProcessor`. Also ask whether separate beans are
needed at all: one bean holding a `Map<String, TenantClient>` is often simpler and easier to test.

**Q: An `@Async` method on a bean is still running synchronously. Walk through your diagnosis.**
Check, in order: is `@EnableAsync` present; is the call coming from another bean (self-invocation skips the
proxy); is the method `private` or `final`, which a proxy can't intercept; and is the bean really a Spring bean, not created with `new`?
Then check the return type: `void` or `CompletableFuture`. Exceptions from a `void` async method go to an
`AsyncUncaughtExceptionHandler`, not to the caller, so failures can look like silence.

## Worked example

One Spring Boot application that prints the bean life cycle, the prototype-in-singleton trap, full versus lite
`@Configuration`, and synchronous events. Generate a Spring Boot 4.2 project with no extra dependencies
(`spring-boot-starter` only), name it `core`, and replace the generated application class.

Save as `src/main/java/com/example/core/CoreApplication.java`:

```java
package com.example.core;

import jakarta.annotation.PostConstruct;
import jakarta.annotation.PreDestroy;
import org.springframework.beans.factory.DisposableBean;
import org.springframework.beans.factory.InitializingBean;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.config.BeanPostProcessor;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.context.ConfigurableApplicationContext;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Scope;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;

@SpringBootApplication
public class CoreApplication {
    public static void main(String[] args) {
        try (ConfigurableApplicationContext ctx = SpringApplication.run(CoreApplication.class, args)) {
            System.out.println("--- scopes");
            ReportService reports = ctx.getBean(ReportService.class);
            reports.print();
            reports.print();
            System.out.println("--- @Configuration");
            System.out.println("full mode, same clock: " + (ctx.getBean(FullConfig.class).a() == ctx.getBean(FullConfig.class).b()));
            System.out.println("lite mode, same clock: " + (ctx.getBean(LiteConfig.class).a() == ctx.getBean(LiteConfig.class).b()));
            System.out.println("--- events");
            ctx.publishEvent(new OrderPlaced(42));
            System.out.println("publishEvent returned");
            System.out.println("--- shutdown");
        }
    }
}

record OrderPlaced(long id) {}

class Clock {}

class Lifecycle implements InitializingBean, DisposableBean {
    Lifecycle() { System.out.println("1 constructor"); }
    @PostConstruct void postConstruct() { System.out.println("3 @PostConstruct"); }
    @Override public void afterPropertiesSet() { System.out.println("4 afterPropertiesSet"); }
    void customInit() { System.out.println("5 initMethod"); }
    @PreDestroy void preDestroy() { System.out.println("7 @PreDestroy"); }
    @Override public void destroy() { System.out.println("8 DisposableBean.destroy"); }
    void customDestroy() { System.out.println("9 destroyMethod"); }
}

@Component
class Tracer implements BeanPostProcessor {
    @Override public Object postProcessBeforeInitialization(Object bean, String name) {
        if (bean instanceof Lifecycle) System.out.println("2 BeanPostProcessor before init");
        return bean;
    }
    @Override public Object postProcessAfterInitialization(Object bean, String name) {
        if (bean instanceof Lifecycle) System.out.println("6 BeanPostProcessor after init (proxies are made here)");
        return bean;
    }
}

@Configuration
class LifecycleConfig {
    @Bean(initMethod = "customInit", destroyMethod = "customDestroy")
    Lifecycle lifecycle() { return new Lifecycle(); }
}

@Component
@Scope("prototype")
class ReportBuilder {
    private static int created;
    final int number = ++created;
}

@Component
class ReportService {
    private final ReportBuilder injectedOnce;
    private final ObjectProvider<ReportBuilder> fresh;

    ReportService(ReportBuilder injectedOnce, ObjectProvider<ReportBuilder> fresh) {
        this.injectedOnce = injectedOnce;
        this.fresh = fresh;
    }

    void print() {
        System.out.println("injected #" + injectedOnce.number + ", from provider #" + fresh.getObject().number);
    }
}

@Configuration
class FullConfig {
    @Bean Clock clock() { return new Clock(); }
    Clock a() { return clock(); }
    Clock b() { return clock(); }
}

@Configuration(proxyBeanMethods = false)
class LiteConfig {
    @Bean Clock liteClock() { return new Clock(); }
    Clock a() { return liteClock(); }
    Clock b() { return liteClock(); }
}

@Component
class OrderListener {
    @EventListener
    void on(OrderPlaced event) {
        System.out.println("listener got order " + event.id() + " on thread " + Thread.currentThread().getName());
    }
}
```

Build with `./mvnw -q package -DskipTests`, then run
`java -jar target/core-0.0.1-SNAPSHOT.jar --spring.main.banner-mode=off --logging.level.root=off`.

Expected output:

```text
1 constructor
2 BeanPostProcessor before init
3 @PostConstruct
4 afterPropertiesSet
5 initMethod
6 BeanPostProcessor after init (proxies are made here)
--- scopes
injected #1, from provider #2
injected #1, from provider #3
--- @Configuration
full mode, same clock: true
lite mode, same clock: false
--- events
listener got order 42 on thread main
publishEvent returned
--- shutdown
7 @PreDestroy
8 DisposableBean.destroy
9 destroyMethod
```

The injected prototype is always `#1`, while each `getObject()` makes a new one. Only the CGLIB-enhanced class
returns the same `Clock` twice. The listener ran on `main` before `publishEvent` returned. One surprise: the
custom post-processor's "before" callback ran before `@PostConstruct`, because `@PostConstruct` is itself handled
by Spring's own post-processing. Never depend on that relative order.

## Practise it

**Practice:** Make `ReportBuilder` implement `DisposableBean` and explain why its `destroy()` never prints. Then
add `@Async` to the listener and `@EnableAsync` to the application, and explain the new order of the event lines.

## References
- [Spring Framework: customising the nature of a bean (life-cycle callbacks)](https://docs.spring.io/spring-framework/reference/core/beans/factory-nature.html)
- [Spring Framework: basic concepts, @Bean and @Configuration (full and lite mode)](https://docs.spring.io/spring-framework/reference/core/beans/java/basic-concepts.html)
- [Spring Framework: proxying mechanisms](https://docs.spring.io/spring-framework/reference/core/aop/proxying.html)
- [Spring Framework: programmatic bean registration](https://docs.spring.io/spring-framework/reference/core/beans/java/programmatic-bean-registration.html)
