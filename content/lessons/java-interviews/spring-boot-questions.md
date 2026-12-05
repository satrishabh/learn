**Baseline:** Spring Boot 3 and 4 (Spring Framework 6 and 7, Java 17+, `jakarta.*` packages); the proxy and
configuration-order behaviour below was checked on Spring Boot 4.2.0. The ideas are the same in both lines. **Prerequisites:** the Spring Boot topic, or one service you have built with it.

Most Java backend roles use Spring. Interviewers want to know whether you understand what Spring does for you at
run time, especially proxies, transactions and JPA, because that's where the production bugs are.

## Inversion of control and dependency injection

The **container** (the `ApplicationContext`) creates your objects (**beans**), wires their dependencies, and
manages their life cycle. Your classes declare what they need instead of creating it.

- **Prefer constructor injection.** Dependencies can be `final`, the object can't exist half-built, and tests can
  call the constructor directly. Field injection (`@Autowired` on a field) hides dependencies and needs
  reflection in tests.
- Beans are matched **by type**. With several candidates, use `@Qualifier`, or mark one `@Primary`.
- Spring Boot 2.6 and later refuse **circular dependencies** by default. Treat one as a design smell: extract the
  shared logic into a third bean.

## Declaring beans

- `@Component`, `@Service`, `@Repository` and `@Controller` mark classes found by component scanning.
  `@Repository` also translates persistence exceptions into Spring's `DataAccessException` hierarchy.
- A `@Bean` method in a `@Configuration` class creates a bean you can't annotate, such as a third-party client.
- **Scopes:** `singleton` (the default, one per container), `prototype` (a new one per lookup), and `request` or
  `session` in web apps. A singleton is shared by every request thread, so it must be **stateless** or
  thread-safe. A prototype injected into a singleton is created only once; use `ObjectProvider` to get a fresh one.

## How Spring Boot auto-configuration works

`@SpringBootApplication` combines `@SpringBootConfiguration`, `@EnableAutoConfiguration` and `@ComponentScan`.
Auto-configuration classes are listed in `META-INF/spring/...AutoConfiguration.imports` files on the class path.
Each is guarded by conditions such as `@ConditionalOnClass` (is the library present?) and
`@ConditionalOnMissingBean` (has the app defined its own?). That's why adding a starter "just works", and why
defining your own bean of the same type switches the default off. Run with `--debug`, or use the Actuator
`conditions` endpoint, to see which conditions matched.

**Configuration precedence**, highest first: command-line arguments (`--demo.source=x`), then Java system
properties (`-Ddemo.source=x`), then environment variables (`DEMO_SOURCE=x`, matched by relaxed binding), then
profile-specific files (`application-prod.yml`), then `application.yml`. Bind related settings to a
`@ConfigurationProperties` record rather than scattering `@Value`.

## Proxies, AOP and `@Transactional`

`@Transactional`, `@Cacheable`, `@Async` and `@PreAuthorize` work through **proxies**. Spring injects a proxy
that wraps your bean. The proxy starts the transaction, calls your method, then commits or rolls back. Plain Spring
Framework gives a bean that implements an interface a JDK dynamic proxy, and other beans a CGLIB subclass.
**Spring Boot** sets `spring.aop.proxy-target-class=true` by default, so it uses a CGLIB subclass even when the
bean has an interface (the class name contains `$$SpringCGLIB$$`). That's why injecting the concrete class works
in Boot but fails with JDK proxies, and why `final` classes and methods can't be advised there.

The interview favourites follow from this:
- **Self-invocation bypasses the proxy.** If `placeOrder()` calls `this.saveAudit()` in the same class,
  `saveAudit`'s `@Transactional(propagation = REQUIRES_NEW)` is ignored, because the call never passes through
  the proxy. Move the method to another bean.
- **Visibility.** `private` methods are never proxied. Spring 6 proxies `protected` and package-private methods
  on class-based proxies, but `public` is the safe choice.
- **Rollback rules.** By default a transaction rolls back on unchecked exceptions and `Error`s, **not** on checked
  exceptions. Use `rollbackFor = Exception.class` if a checked exception should roll back, or, since Spring
  Framework 6.2, switch the whole application with `@EnableTransactionManagement(rollbackOn =
  RollbackOn.ALL_EXCEPTIONS)`, which its Javadoc recommends unless you rely on checked exceptions that commit.
- **Swallowed exceptions.** Catching the exception inside the transactional method means the proxy sees success
  and commits.
- **Propagation.** `REQUIRED` (the default) joins an existing transaction. `REQUIRES_NEW` suspends it and starts a
  new one, for example for an audit row that must survive a rollback.

## JPA and Hibernate questions

- **N+1 queries:** loading 100 orders, then touching `order.getCustomer()` on each, runs 1 + 100 queries. Fix with
  a `join fetch` query, an `@EntityGraph`, or batch fetching. Find it by enabling SQL logging or counting queries
  in a test.
- **Fetch defaults:** `@ManyToOne` and `@OneToOne` are eager; `@OneToMany` and `@ManyToMany` are lazy. Making
  everything lazy and fetching on purpose is a common team rule.
- **`LazyInitializationException`:** a lazy relation was touched after the persistence context closed. Fetch what
  the use case needs inside the transaction, or map to a DTO there.
- **Open session in view** is on by default in Spring Boot, with a start-up warning. It hides lazy-loading
  problems by keeping a connection during view rendering. Many teams set `spring.jpa.open-in-view=false`.
- **Dirty checking:** a managed entity changed inside a transaction is saved at commit, with no `save()` call.

## Web layer and testing

- `@RestControllerAdvice` with `@ExceptionHandler` maps exceptions to responses. Spring 6 supports the RFC 9457
  `ProblemDetail` error format.
- Validate request bodies with `@Valid` and Bean Validation annotations, and return 400 with field errors.
- **Test slices** start only part of the context: `@WebMvcTest` for controllers, `@DataJpaTest` for
  repositories. `@SpringBootTest` starts everything; use it for a few integration tests, ideally against a real
  database in Testcontainers. Replace beans with `@MockitoBean`: `@MockBean` was deprecated for removal in Boot
  3.4 and is gone in Boot 4.

## Worked example: why self-invocation skips the proxy

This plain-Java program builds a JDK dynamic proxy, the kind plain Spring uses for an interface, and shows exactly
which calls get the "transaction". A CGLIB subclass behaves the same way here: the self-call inside the target
still never reaches the proxy.

Save as `ProxyDemo.java`.

```java
import java.lang.reflect.InvocationHandler;
import java.lang.reflect.Proxy;

public class ProxyDemo {
    interface OrderService {
        void placeOrder();
        void saveAudit();
    }

    static class DefaultOrderService implements OrderService {
        public void placeOrder() {
            System.out.println("placeOrder runs");
            saveAudit();                    // this.saveAudit(): a direct call, not through the proxy
        }

        public void saveAudit() {
            System.out.println("saveAudit runs");
        }
    }

    public static void main(String[] args) {
        OrderService target = new DefaultOrderService();
        InvocationHandler transactional = (proxy, method, methodArgs) -> {
            System.out.println("begin transaction for " + method.getName());
            try {
                return method.invoke(target, methodArgs);
            } finally {
                System.out.println("end transaction for " + method.getName());
            }
        };
        OrderService service = (OrderService) Proxy.newProxyInstance(
                OrderService.class.getClassLoader(), new Class<?>[] {OrderService.class}, transactional);

        service.placeOrder();
        System.out.println("---");
        service.saveAudit();
    }
}
```

Run `java ProxyDemo.java`. Expected output:

```text
begin transaction for placeOrder
placeOrder runs
saveAudit runs
end transaction for placeOrder
---
begin transaction for saveAudit
saveAudit runs
end transaction for saveAudit
```

When `placeOrder` calls `saveAudit`, no transaction starts for it, because the call goes straight to the target
object. Only callers outside the bean go through the proxy.

## Interview questions

These were checked against Spring Framework 7.1.0 with `AnnotationConfigApplicationContext`.

**Q: Two `@Bean` methods in a `@Configuration` class both call `repo()`. How many `Repo` objects exist?**
One. Spring subclasses a full `@Configuration` class with CGLIB, so a call to another `@Bean` method returns the
container's singleton. With `@Configuration(proxyBeanMethods = false)`, or `@Bean` methods in a plain `@Component`
("lite" mode), the calls are ordinary Java calls, and the same setup created three. In lite mode, take the
dependency as a method parameter instead: `@Bean Service service(Repo repo)`.

**Q: Why is an `@Autowired` field `null` inside the constructor?**
Field injection happens after the object is constructed: the constructor printed `repo=null`, and
`afterPropertiesSet` (or a `@PostConstruct` method) saw it set. Constructor injection avoids the question, because
the dependency is a constructor argument.

**Q: Two beans implement `Pay`. What happens when a constructor asks for a `Pay`?**
Start-up fails with `NoUniqueBeanDefinitionException: ... expected single matching bean but found 2: card,upi`.
`@Qualifier("upi")` or `@Primary` resolves it. As a last fallback Spring matches the parameter name, so
`Checkout(Pay upi)` got the `upi` bean, but only when the class was compiled with `-parameters` (Spring Boot's Maven
parent and Gradle plugin add it); compiled without it, the same code failed. Prefer an explicit qualifier.

**Q: How does Spring react to a circular dependency?**
With constructor injection, `A(B)` and `B(A)` can never be built, so start-up fails with
`BeanCurrentlyInCreationException: ... Is there an unresolvable circular reference ...`. With field injection, plain
Spring Framework resolves the cycle by injecting an early reference; the same two classes started. Spring Boot
switches that off (`spring.main.allow-circular-references=false` since 2.6), and with circular references disallowed
the field cycle failed with the same exception.

**Q: Are Spring application events asynchronous?**
No. `publishEvent` calls each `@EventListener` on the publisher's thread (both printed `main`), and a listener's
exception propagates to the publisher: `publisher caught: listener failed`. Add `@Async` (with `@EnableAsync`) for
asynchronous listeners, or `@TransactionalEventListener` to run after the publisher's transaction commits.

**Q: A singleton has a `prototype`-scoped dependency. Is a new prototype created on every call?**
No. The prototype is created once, when the singleton is wired, and then reused. Inject `ObjectProvider<T>` and
call `getObject()` each time you need a fresh instance, or use a scoped proxy.

## Practise it

**Practice:** A colleague's `@Transactional` method catches an `IOException` from a file upload, logs it, and
returns. The database rows it wrote earlier are still there. Explain why, and give two fixes.

## References
- [Spring Framework: declarative transaction management](https://docs.spring.io/spring-framework/reference/data-access/transaction/declarative.html)
- [Spring Framework: proxying mechanisms](https://docs.spring.io/spring-framework/reference/core/aop/proxying.html)
- [Spring Boot: creating your own auto-configuration](https://docs.spring.io/spring-boot/reference/features/developing-auto-configuration.html)
- [Spring Boot: externalized configuration order](https://docs.spring.io/spring-boot/reference/features/external-config.html)
