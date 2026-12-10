**Baseline:** Spring Framework 7.1.0 with AspectJ weaver 1.9.27 (the version Spring Boot 4.2.0 uses) on Java 25,
without Spring Boot.
**Prerequisites:** "The IoC container and dependency injection" in this topic, and Java interfaces.

## What you will learn
- What a Spring AOP proxy is, and why `@Transactional` and your own aspects depend on one.
- When Spring creates a JDK dynamic proxy and when a CGLIB subclass, and how Spring Boot changes the default.
- Write an `@Aspect` with `@Around` advice.
- Why a method calling another method on `this` skips the advice, and how to fix it.
- Which methods a proxy can't intercept.

## Proxies: an object in front of your object
Aspect-oriented programming (AOP) adds behaviour, such as timing, auditing or a transaction, around method calls
without writing it into each method. Spring AOP does it with a **proxy**: when a bean needs advice, the container
hands out a proxy object instead of the bean itself. Callers get the proxy injected, call it, and the proxy runs
the advice and then calls the real object, the **target**.

Spring's transaction support works the same way. The reference says that in proxy mode, which is the default, "only
external method calls coming in through the proxy are intercepted".

```mermaid
sequenceDiagram
  participant C as Caller
  participant P as Proxy
  participant A as Audit advice
  participant T as Target (QuizGrading)
  C->>P: gradeAll(answers)
  P->>A: before the call
  A->>T: proceed(): gradeAll(answers)
  T->>T: this.grade(a), three times, no proxy involved
  T-->>A: total
  A-->>C: total
```

## JDK dynamic proxies and CGLIB
Spring makes proxies in two ways (since Spring Framework 7.0, `@Proxyable` can also choose the type for a single
bean):
- **JDK dynamic proxy.** If the target implements at least one interface, Spring by default creates a proxy that
  implements the same interfaces. The bean you get is a `$Proxy` class, not your class, so you must inject it by
  the interface.
- **CGLIB proxy.** If the target implements no interface, Spring generates a subclass of it and overrides the
  methods to add the advice.

`@EnableAspectJAutoProxy(proxyTargetClass = true)` forces CGLIB for every bean; its default is `false`. Spring Boot
chooses differently: its documentation says Boot configures Spring AOP to use CGLIB proxies by default, and
`spring.aop.proxy-target-class=false` switches back to JDK proxies.

Because a CGLIB proxy is a subclass, it can only intercept methods it can override. The Spring reference says
`final` and `private` methods can't be advised. A JDK proxy only sees methods declared in the interface.

## Writing an aspect
An aspect is a class annotated with `@Aspect` and registered as a bean. `@EnableAspectJAutoProxy` on a
configuration class turns on the support, and needs the `aspectjweaver` library on the class path. (Spring Boot
enables it for you when AspectJ is present.) Advice methods say when to run: `@Before`, `@AfterReturning`,
`@AfterThrowing`, `@After` and `@Around`. An `@Around` method receives a `ProceedingJoinPoint` and must call
`proceed()` for the real method to run.

The string in the annotation is a **pointcut**, which selects the methods. `execution(* learn.LessonApp.Grading+.*(..))`
means any method of `Grading` or its implementations, with any arguments and any return type.

## Self-invocation skips the proxy
Once a call has passed through the proxy and reached the target, the target is an ordinary object. If one of its
methods calls another with `this.grade(a)`, or just `grade(a)`, the call goes straight to the target. The Spring
reference puts it this way: self-invocation "is not going to result in the advice associated with a method
invocation getting a chance to run."

The same goes for transactions. A `@Transactional` method called from another method of the same bean does not get
a transaction of its own; the reference says it does not lead to an actual transaction at run time.

The fixes, in the order the Spring reference recommends them:
1. **Refactor so the self-invocation doesn't happen.** Move the method into another bean, and inject that bean.
   The reference calls this the best approach.
2. **Call through a reference to the proxy** instead of `this`.
3. **`AopContext.currentProxy()`**, with `exposeProxy` turned on. The reference says this approach "is highly
   discouraged" in favour of the first two.

AspectJ load-time or compile-time weaving doesn't have the problem, because it changes the bytecode instead of
using a proxy, but it needs more set-up.

## Common mistakes
- **`@Transactional` on a helper called from the same class.** The helper runs inside whatever transaction the
  caller has, or none. Put it in another bean.
- **Injecting the implementation class of a JDK-proxied bean.** The bean is a `$Proxy` that implements the
  interface, not a subclass of your class: looking it up as `QuizGrading` fails with `NoSuchBeanDefinitionException`. Inject
  the interface.
- **`final` or `private` advised methods.** A CGLIB proxy can't override them, so the advice silently doesn't run.
- **Assuming the plain-Spring default under Spring Boot.** Boot uses CGLIB by default; a test with plain Spring may
  use a JDK proxy for the same bean.
- **Forgetting `proceed()` in `@Around` advice.** The real method never runs, and the caller gets whatever the
  advice returns.

## Worked example
An audit aspect records every call that goes through a proxy. `QuizGrading` implements an interface, so it gets a
JDK proxy; `Certificates` doesn't, so it gets a CGLIB proxy. Use the `pom.xml` from "The IoC container and
dependency injection" with `artifactId` `learn-aop`, and add one dependency:

```xml
<dependency>
  <groupId>org.aspectj</groupId>
  <artifactId>aspectjweaver</artifactId>
  <version>1.9.27</version>
</dependency>
```

`src/main/java/learn/LessonApp.java`:

```java
package learn;

import java.util.ArrayList;
import java.util.List;
import org.aspectj.lang.ProceedingJoinPoint;
import org.aspectj.lang.annotation.Around;
import org.aspectj.lang.annotation.Aspect;
import org.springframework.aop.support.AopUtils;
import org.springframework.context.annotation.AnnotationConfigApplicationContext;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.EnableAspectJAutoProxy;

public class LessonApp {

    /** Records every call that goes through the proxy. */
    @Aspect
    static class Audit {
        final List<String> log = new ArrayList<>();

        @Around("execution(* learn.LessonApp.Grading+.*(..)) || execution(* learn.LessonApp.Certificates.*(..))")
        Object record(ProceedingJoinPoint call) throws Throwable {
            log.add(call.getSignature().getName());
            return call.proceed();
        }
    }

    interface Grading {
        int grade(String answer);
        int gradeAll(List<String> answers);
    }

    static class QuizGrading implements Grading {
        public int grade(String answer) { return answer.isBlank() ? 0 : 10; }

        public int gradeAll(List<String> answers) {
            int total = 0;
            for (String a : answers) total += grade(a);   // this.grade(a): a plain call, not through the proxy
            return total;
        }
    }

    /** The fix: the loop lives in another bean, so each call goes through the proxy. */
    static class Gradebook {
        private final Grading grading;

        Gradebook(Grading grading) { this.grading = grading; }

        int total(List<String> answers) {
            int total = 0;
            for (String a : answers) total += grading.grade(a);   // the injected proxy
            return total;
        }
    }

    static class Certificates {                         // no interface: Spring has to subclass it
        String issue(String learner) { return "certificate for " + learner; }
        final String preview(String learner) { return "preview for " + learner; }
    }

    @Configuration
    @EnableAspectJAutoProxy
    static class AppConfig {
        @Bean Audit audit() { return new Audit(); }
        @Bean Grading grading() { return new QuizGrading(); }
        @Bean Gradebook gradebook(Grading grading) { return new Gradebook(grading); }
        @Bean Certificates certificates() { return new Certificates(); }
    }

    public static void main(String[] args) {
        try (var context = new AnnotationConfigApplicationContext(AppConfig.class)) {
            Audit audit = context.getBean(Audit.class);
            Grading grading = context.getBean(Grading.class);
            Certificates certificates = context.getBean(Certificates.class);

            System.out.println("Grading bean: JDK proxy " + AopUtils.isJdkDynamicProxy(grading)
                    + ", class name starts with $Proxy: " + grading.getClass().getSimpleName().startsWith("$Proxy"));
            System.out.println("Certificates bean: CGLIB proxy " + AopUtils.isCglibProxy(certificates));

            grading.grade("42");
            System.out.println("after grade: " + audit.log);
            audit.log.clear();

            grading.gradeAll(List.of("a", "b", "c"));
            System.out.println("after gradeAll of 3 answers: " + audit.log);
            audit.log.clear();

            context.getBean(Gradebook.class).total(List.of("a", "b", "c"));
            System.out.println("after Gradebook.total of 3 answers: " + audit.log);
            audit.log.clear();

            certificates.issue("asha");
            certificates.preview("asha");
            System.out.println("after issue and preview: " + audit.log);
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
Grading bean: JDK proxy true, class name starts with $Proxy: true
Certificates bean: CGLIB proxy true
after grade: [grade]
after gradeAll of 3 answers: [gradeAll]
after Gradebook.total of 3 answers: [grade, grade, grade]
after issue and preview: [issue]
```

What happened:
- `grading` is a JDK proxy, and `certificates`, which has no interface, is a CGLIB proxy.
- `gradeAll` went through the proxy, but its three calls to `grade` didn't: they were calls on `this`.
- `Gradebook` holds the injected proxy, so each of its three `grade` calls was recorded. This is the refactoring
  fix.
- `preview` is `final`, so the CGLIB subclass couldn't override it and the advice didn't run.

## Practice and self-review
- Add `@EnableAspectJAutoProxy(proxyTargetClass = true)` and run again. What does the first line print now, and can
  you inject `QuizGrading` by its class?
- Remove `final` from `preview` and check that it is recorded.
- Change `Audit` so that, for `gradeAll`, it doesn't call `proceed()` and returns `-1`. What do callers see?
- A colleague's `@Transactional` method `saveAll` calls `save` on `this`, and `save` is marked
  `@Transactional(propagation = REQUIRES_NEW)`. Explain why each item is not saved in its own transaction, and
  restructure the code so it is.

## References
- [Spring Framework reference: understanding AOP proxies and self-invocation](https://docs.spring.io/spring-framework/reference/core/aop/proxying.html)
- [AOP proxies: JDK dynamic proxies and CGLIB](https://docs.spring.io/spring-framework/reference/core/aop/introduction-proxies.html)
- [Enabling @AspectJ support](https://docs.spring.io/spring-framework/reference/core/aop/ataspectj/aspectj-support.html)
- [Declaring advice: @Before to @Around, and proceed()](https://docs.spring.io/spring-framework/reference/core/aop/ataspectj/advice.html)
- [@EnableAspectJAutoProxy: proxyTargetClass and exposeProxy](https://docs.spring.io/spring-framework/docs/current/javadoc-api/org/springframework/context/annotation/EnableAspectJAutoProxy.html)
- [Using @Transactional: proxy mode and self-invocation](https://docs.spring.io/spring-framework/reference/data-access/transaction/declarative/annotations.html)
- [Spring Boot: AOP and spring.aop.proxy-target-class](https://docs.spring.io/spring-boot/reference/features/aop.html)
- [aspectjweaver versions on Maven Central](https://repo1.maven.org/maven2/org/aspectj/aspectjweaver/)
