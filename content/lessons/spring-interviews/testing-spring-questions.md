**Baseline:** Spring Boot 4.2.0 (Spring Framework 7.1, JUnit 6.1, Mockito 5, Testcontainers 2.0), Java 21. **Who this is for:** developers who write Spring tests and want to explain which test to write, how fast it is, and what it can miss.

## The test toolbox in Boot 4

| Tool | Starts | Use it for |
|---|---|---|
| Plain JUnit and Mockito | Nothing | Domain logic and services with constructor injection |
| `@WebMvcTest(Controller.class)` | MVC infrastructure, the named controller, advice, filters | Mapping, validation, JSON, status codes, security rules |
| `@DataJpaTest` | JPA, repositories, a database; each test rolled back | Queries, mappings, constraints |
| `@SpringBootTest` | The whole application | A few end-to-end paths and wiring |
| Testcontainers with `@ServiceConnection` | A real PostgreSQL, Kafka or Redis in Docker | Anything where an in-memory substitute would lie |

Names to know for Boot 4: the slice annotations moved into per-technology test modules, such as
`org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest`, brought in by starters such as
`spring-boot-starter-webmvc-test`. `@MockitoBean` and `@MockitoSpyBean` come from Spring Framework itself
(`@MockBean` is gone). `MockMvcTester` gives MockMvc with AssertJ assertions, and `RestTestClient` (Framework 7)
is the non-reactive sibling of `WebTestClient`; Boot 4.2 deprecates `TestRestTemplate` in its favour.

## Starter questions

**Q: What is a test slice?**
An annotation that starts only the part of the application one layer needs. `@WebMvcTest` loads controllers,
`@ControllerAdvice`, converters and filters, but not services or repositories, so it starts fast and fails only
for web reasons. Anything the controller needs from other layers is provided by `@MockitoBean`.

**Q: What does `@MockitoBean` do?**
It replaces (or adds) a bean in the test's application context with a Mockito mock, reset after each test. Use
it for collaborators outside the slice. In a plain unit test, don't use it at all: create the object with
`new` and pass mocks to its constructor.

**Q: What does `@SpringBootTest` start, and with which web environment?**
The full context, as in production. `webEnvironment = MOCK` (the default) uses a mock servlet environment, and
MockMvc needs `@AutoConfigureMockMvc` in Boot 4. `RANDOM_PORT` starts the real server on a free port; inject a
`RestTestClient` with `@AutoConfigureRestTestClient`.

## Beginner questions

**Q: Why is my test suite slow even though each test is small?**
Spring caches application contexts between test classes, keyed by their configuration. Every different
combination of `@MockitoBean`s, properties, profiles or `@Import`s builds a new context, and `@DirtiesContext`
throws one away. Standardise a few base configurations, move mocks into them, and remove unneeded
`@DirtiesContext`. The test logs show when a new context starts.

**Q: Does `@Transactional` on a test roll back everything?**
Only what runs in the test's own thread and transaction. `@DataJpaTest` uses that for clean isolation. With
`@SpringBootTest(webEnvironment = RANDOM_PORT)` the request runs on a server thread in its own transaction and
commits, so clean up explicitly. Also, rollback means the flush may never happen, so a constraint violation can
stay hidden: call `flush()` in tests that check constraints.

**Q: What does `@DataJpaTest` do about the database?**
By default (`@AutoConfigureTestDatabase(replace = NON_TEST)`) it replaces the application's `DataSource` with an
embedded one unless the `DataSource` was defined for the test, for example by a `@ServiceConnection`
container. H2 accepts SQL that PostgreSQL rejects and the reverse, so test queries against the real engine.

## Intermediate questions

**Q: How does `@ServiceConnection` work?**
You declare a container, such as `@Container @ServiceConnection static PostgreSQLContainer postgres = new
PostgreSQLContainer("postgres:17")` with Testcontainers 2's `org.testcontainers.postgresql.PostgreSQLContainer`,
and add `spring-boot-testcontainers`. Boot creates a `ConnectionDetails` bean, here `JdbcConnectionDetails`, from
the running container, and the auto-configuration uses it instead of `spring.datasource.*`. Before this you wrote
`@DynamicPropertySource` methods by hand, which still work and suit unusual properties.

**Q: Why might a Testcontainers test fail only when run with other test classes?**
With the JUnit extension, a `static @Container` stops after its test class, but Spring may reuse the cached
context, still pointing at the stopped container, in the next class. Boot's documentation recommends declaring
containers as beans in a `@TestConfiguration` and importing it, so the container lives as long as the cached
context. A shared singleton container started once is the other common fix.

**Q: `MockMvc` or a real HTTP call?**
MockMvc runs the dispatcher in-process with mock request objects: fast, and you can inspect the handler, but no
real network, no servlet container error pages and no real filters registered outside Spring. A real call through
`RestTestClient` on `RANDOM_PORT` checks serialisation and the container as clients see it. Use MockMvc for
most web tests and a few real-port tests for confidence.

## Final-round questions

**Q: Design the test strategy for a service with a database, a Kafka topic and two HTTP dependencies.**
Many unit tests for domain logic. `@WebMvcTest` for every endpoint, including validation and security failures.
`@DataJpaTest` against Testcontainers PostgreSQL for the repository queries. Stub the HTTP dependencies with
WireMock or `MockRestServiceServer` and test timeouts and error mapping. A few `@SpringBootTest` journeys with
PostgreSQL and Kafka containers. Consumer-driven contract tests where other teams depend on the API.
Keep the number of distinct contexts small.

**Q: A test passes alone and fails in the full suite. How do you debug it?**
Suspect shared state: a context reused with data left by another class, a static field, a singleton bean
mutated by a test, a mock configured in one class and expected in another, or test order. Run the two classes
together to reproduce, check whether a context is cached across them, and make each test create the data it
needs and clean up what it commits. Never fix it with `@DirtiesContext` everywhere: the suite gets slower and the
cause stays hidden.

**Q: How do you test that a `@Transactional(readOnly = true)` or a retry annotation is really applied?**
Behaviour, not annotations: such features work through proxies, so they only take effect when the bean comes
from the context. Write an integration test that calls the bean through Spring and asserts the effect, such as
the number of attempts recorded by a stubbed dependency, or the absence of a flush. A unit test with `new`
proves nothing about proxies.

## Worked example

One small catalogue service, tested three ways. Generate a Spring Boot 4.2 project named `catalog` with
**Spring Web**, **Spring Data JPA** and **H2 Database**; start.spring.io adds the matching `-test` starters.

Save as `src/main/java/com/example/catalog/Catalog.java`:

```java
package com.example.catalog;

import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.Id;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Service;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;

@Entity
class Product {
    @Id @GeneratedValue Long id;
    String sku;
    int price;
    protected Product() {}
    Product(String sku, int price) { this.sku = sku; this.price = price; }
}

interface ProductRepository extends JpaRepository<Product, Long> {
    Optional<Product> findBySku(String sku);
    List<Product> findByPriceLessThanOrderByPriceAsc(int max);
}

record ProductView(String sku, int price) {}

@Service
class CatalogService {
    private final ProductRepository products;
    CatalogService(ProductRepository products) { this.products = products; }

    Optional<ProductView> find(String sku) {
        return products.findBySku(sku).map(p -> new ProductView(p.sku, p.price));
    }
}

@RestController
class CatalogController {
    private final CatalogService catalog;
    CatalogController(CatalogService catalog) { this.catalog = catalog; }

    @GetMapping("/products/{sku}")
    ResponseEntity<ProductView> get(@PathVariable String sku) {
        return ResponseEntity.of(catalog.find(sku));
    }
}
```

Save as `src/test/java/com/example/catalog/CatalogControllerTest.java`:

```java
package com.example.catalog;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.BDDMockito.given;

import java.util.Optional;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.http.HttpStatus;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.assertj.MockMvcTester;

@WebMvcTest(CatalogController.class)          // MVC only: no service, no JPA, no database
class CatalogControllerTest {
    @Autowired MockMvcTester mvc;
    @MockitoBean CatalogService catalog;

    @Test
    void returnsProduct() {
        given(catalog.find("lamp")).willReturn(Optional.of(new ProductView("lamp", 25)));
        assertThat(mvc.get().uri("/products/lamp"))
            .hasStatusOk()
            .bodyJson().isLenientlyEqualTo("{\"sku\":\"lamp\",\"price\":25}");
    }

    @Test
    void unknownSkuIs404() {
        given(catalog.find("desk")).willReturn(Optional.empty());
        assertThat(mvc.get().uri("/products/desk")).hasStatus(HttpStatus.NOT_FOUND);
    }
}
```

Save as `src/test/java/com/example/catalog/ProductRepositoryTest.java`:

```java
package com.example.catalog;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.data.jpa.test.autoconfigure.DataJpaTest;

@DataJpaTest                                  // JPA only, embedded database, each test rolled back
class ProductRepositoryTest {
    @Autowired ProductRepository products;

    @Test
    void derivedQueryFiltersAndSorts() {
        products.save(new Product("desk", 120));
        products.save(new Product("lamp", 25));
        products.save(new Product("pen", 2));
        assertThat(products.findByPriceLessThanOrderByPriceAsc(100))
            .extracting(p -> p.sku).containsExactly("pen", "lamp");
    }
}
```

Save as `src/test/java/com/example/catalog/CatalogApiTest.java`:

```java
package com.example.catalog;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.resttestclient.autoconfigure.AutoConfigureRestTestClient;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.SpringBootTest.WebEnvironment;
import org.springframework.test.web.servlet.client.RestTestClient;

@SpringBootTest(webEnvironment = WebEnvironment.RANDOM_PORT)   // the whole app on a real port
@AutoConfigureRestTestClient
class CatalogApiTest {
    @Autowired RestTestClient client;
    @Autowired ProductRepository products;

    @Test
    void endToEnd() {
        products.save(new Product("lamp", 25));
        client.get().uri("/products/lamp").exchange()
            .expectStatus().isOk()
            .expectBody().json("{\"sku\":\"lamp\",\"price\":25}");
        products.deleteAll();                 // no rollback here: the server ran in other threads
    }
}
```

Run the tests, then print one summary line per test class without the timings:

```bash
./mvnw -q test
grep -h "Tests run" target/surefire-reports/*.txt | sed 's/, Time elapsed.* -- in / in /'
```

Expected output:

```text
Tests run: 1, Failures: 0, Errors: 0, Skipped: 0 in com.example.catalog.CatalogApiTest
Tests run: 2, Failures: 0, Errors: 0, Skipped: 0 in com.example.catalog.CatalogControllerTest
Tests run: 1, Failures: 0, Errors: 0, Skipped: 0 in com.example.catalog.ProductRepositoryTest
```

The controller test never touched a database: the service was a mock. The repository test ran the derived query
against an embedded database and rolled back. The API test started Tomcat on a random port and had to delete
its own data.

## Practise it

**Practice:** Add a `@MockitoBean CatalogService` to `CatalogApiTest` and watch the log: a second full context
starts, because the configuration differs. Then, if Docker is available, add `spring-boot-testcontainers` and
`org.testcontainers:testcontainers-postgresql` plus the PostgreSQL driver, and run `ProductRepositoryTest`
against a `@ServiceConnection` container.

## References
- [Spring Boot: testing Spring Boot applications](https://docs.spring.io/spring-boot/reference/testing/spring-boot-applications.html)
- [Spring Boot: Testcontainers](https://docs.spring.io/spring-boot/reference/testing/testcontainers.html)
- [Spring Framework: bean overriding in tests (@MockitoBean)](https://docs.spring.io/spring-framework/reference/testing/testcontext-framework/bean-overriding.html)
- [Spring Framework: RestTestClient](https://docs.spring.io/spring-framework/reference/testing/resttestclient.html)
