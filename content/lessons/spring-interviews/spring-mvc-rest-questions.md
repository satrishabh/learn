**Baseline:** Spring Boot 4.2.0 (Spring Framework 7.1, Jackson 3), Java 21. **Who this is for:** developers who write REST controllers and want to explain what happens between the socket and their method. The Spring Boot topic's *Global error handling and API design* lesson builds the basics; here you defend the design.

## One request through Spring MVC

1. The servlet container (embedded Tomcat) runs the **filter chain**: Spring Security, CORS and
   `ForwardedHeaderFilter` live here, before Spring MVC sees anything.
2. `DispatcherServlet` asks its `HandlerMapping`s for a handler. `RequestMappingHandlerMapping` matches path,
   HTTP method, headers, consumes/produces and, in Framework 7, the **API version**.
3. Interceptors' `preHandle` run. Then `RequestMappingHandlerAdapter` builds the method arguments with
   `HandlerMethodArgumentResolver`s: `@PathVariable`, `@RequestParam`, and `@RequestBody`, which uses an
   `HttpMessageConverter` (Jackson for JSON), then validation if the parameter has `@Valid`.
4. The controller returns. A return value handler writes it, again through a message converter chosen by the
   `Accept` header.
5. If anything throws, the `HandlerExceptionResolver`s run: first `@ExceptionHandler` methods (local, then
   `@ControllerAdvice`), then `@ResponseStatus`, then Spring's defaults for its own exceptions.

## Starter questions

**Q: What is the difference between `@Controller` and `@RestController`?**
`@RestController` is `@Controller` plus `@ResponseBody` on every method, so return values are serialised into
the response body instead of being treated as view names.

**Q: What is `ProblemDetail`?**
Spring's model of an RFC 9457 error response: `type`, `title`, `status`, `detail`, `instance`, plus custom
properties, sent as `application/problem+json`. Return it from an `@ExceptionHandler`, or throw an
`ErrorResponseException`. `spring.mvc.problemdetails.enabled=true` makes Spring's own exceptions (bad type
conversion, unsupported media type, invalid API version) use the same format.

**Q: What are `RestClient`, `WebClient` and HTTP interface clients?**
`RestClient` is the synchronous, fluent HTTP client (Framework 6.1 and later). `WebClient` is the reactive,
non-blocking one from WebFlux. An HTTP interface is a Java interface with `@GetExchange` and similar annotations;
Spring generates the implementation on top of either client. `RestTemplate` is deprecated as of Framework 7.1
and scheduled for removal in 8.0.

## Beginner questions

**Q: Where should validation happen, and what errors do you get?**
At the boundary. `@Valid @RequestBody OrderRequest` failing gives `MethodArgumentNotValidException`. Since
Framework 6.1, constraints placed directly on method parameters, such as `@Min(1) @PathVariable long id`, are
checked by built-in method validation and raise `HandlerMethodValidationException`. Both become 400 responses;
map them to one `ProblemDetail` shape with the field errors, and never echo internal messages.

**Q: Filter, interceptor or `@ControllerAdvice`: which for what?**
A servlet `Filter` sees every request, including static files and errors, before Spring MVC: use it for
security, logging correlation IDs and compression. A `HandlerInterceptor` knows which handler was chosen: use it
for per-endpoint concerns such as auditing. `@ControllerAdvice` handles exceptions and shared model or binding
setup for controllers. Exceptions thrown in a filter never reach `@ControllerAdvice`.

**Q: How do you call another service with an HTTP interface client in Boot 4?**
Declare an interface with `@GetExchange("/stock/{sku}")` methods, add `@ImportHttpServices(group = "stock",
types = StockClient.class)`, and set `spring.http.serviceclient.stock.base-url`. Spring Boot builds the client on a
`RestClient` and applies shared settings such as `spring.http.clients.connect-timeout` and per-group read
timeouts. Always set timeouts: a call without one can block a thread for ever.

## Intermediate questions

**Q: How does API versioning work in Spring Framework 7?**
You choose where the version comes from: a header, a query parameter, a path segment or a media type parameter.
In Boot that is a property such as `spring.mvc.apiversion.use.header=API-Version`. Mappings declare
`version = "2.0"`. Versions are parsed semantically (`3.0` becomes `3.0.0`); an unsupported one gives
`InvalidApiVersionException` and 400. By default a version is required, unless you set a default. A
deprecation handler can add `Deprecation`, `Sunset` and `Link` headers (RFC 9745 and RFC 8594) so clients learn
before you remove a version.

**Q: How does Spring choose the message converter?**
For `@RequestBody`, by the request's `Content-Type`; for the response, by content negotiation between the
`Accept` header and what the converters can write for the return type. If none matches you get 415 for the
request or 406 for the response. In Boot 4 the JSON converter uses Jackson 3, and you customise it by
defining a `JsonMapper` bean or a `JsonMapperBuilderCustomizer`, not an `ObjectMapper`.

**Q: When would you choose WebFlux over Spring MVC?**
When the whole path is non-blocking and you need its strengths: streaming responses, backpressure, many
long-lived connections such as server-sent events, or a gateway that mostly waits on other services. Since Java
21, Spring MVC on virtual threads handles high concurrency with blocking code, which covers most CRUD services
more simply. The trap with WebFlux is one blocking call (JDBC, a blocking SDK) on an event-loop thread, which
stalls every request sharing it.

## Final-round questions

**Q: A partner calls your API with v1 clients you can't upgrade quickly, and you need a breaking change. Design it.**
Introduce `2.0` mappings next to `1.0`, keep v1 behaviour in its own handler or mapper, and share the service
layer. Mark v1 deprecated with a `Sunset` date sent in headers, measure v1 traffic per client with the
`http.server.requests` metric, and remove v1 only when its traffic is gone. Contract tests for both versions keep
v1 from changing by accident.

**Q: Under load, p99 latency of one endpoint jumps to 30 seconds while CPU is idle. What do you suspect?**
Thread starvation on a blocking dependency without timeouts: every Tomcat worker waits on a slow downstream call,
and new requests queue. Confirm with a thread dump (many threads in socket reads) and the HTTP client metrics.
Fix with connect and read timeouts, a bulkhead or concurrency limit (`@ConcurrencyLimit` in Framework 7), a
circuit breaker, and a fallback. Raising the thread count only moves the queue.

**Q: How do you keep error responses consistent across 20 services?**
A shared library with one `@RestControllerAdvice` that extends `ResponseEntityExceptionHandler`, so Spring's
built-in exceptions and your domain exceptions all produce `ProblemDetail`. Agree on `type` URIs per error kind
and a property such as `traceId` for support. Test the shapes with slice tests in each service, and document them
in the OpenAPI spec.

## Worked example

Two API versions of one endpoint, a domain error as `ProblemDetail`, and Spring's own error for an unsupported
version. Generate a Spring Boot 4.2 project named `books` with **Spring Web** (`spring-boot-starter-webmvc`).

Save as `src/main/java/com/example/books/Books.java`:

```java
package com.example.books;

import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.bind.annotation.RestControllerAdvice;

record BookV1(long id, String title) {}
record BookV2(long id, String title, String author) {}

class BookNotFound extends RuntimeException {
    final long id;
    BookNotFound(long id) { super("No book with id " + id); this.id = id; }
}

@RestController
class BookController {
    private static final Map<Long, BookV2> BOOKS = Map.of(1L, new BookV2(1, "Effective Java", "Joshua Bloch"));

    @GetMapping(path = "/books/{id}", version = "1.0")
    BookV1 v1(@PathVariable long id) {
        BookV2 b = find(id);
        return new BookV1(b.id(), b.title());
    }

    @GetMapping(path = "/books/{id}", version = "2.0")
    BookV2 v2(@PathVariable long id) {
        return find(id);
    }

    private BookV2 find(long id) {
        BookV2 book = BOOKS.get(id);
        if (book == null) throw new BookNotFound(id);
        return book;
    }
}

@RestControllerAdvice
class ApiErrors {
    @ExceptionHandler
    ProblemDetail notFound(BookNotFound e) {
        ProblemDetail problem = ProblemDetail.forStatusAndDetail(HttpStatus.NOT_FOUND, e.getMessage());
        problem.setTitle("Book not found");
        problem.setProperty("bookId", e.id);
        return problem;
    }
}
```

Save as `src/main/resources/application.properties`:

```properties
spring.mvc.apiversion.use.header=API-Version
spring.mvc.apiversion.default=1.0
spring.mvc.problemdetails.enabled=true
```

Start it with `./mvnw spring-boot:run` and, from a second terminal:

```bash
curl -s localhost:8080/books/1; echo
curl -s -H "API-Version: 2.0" localhost:8080/books/1; echo
curl -s -H "API-Version: 2.0" localhost:8080/books/9; echo
curl -s -H "API-Version: 3.0" localhost:8080/books/1; echo
```

Expected output:

```text
{"id":1,"title":"Effective Java"}
{"id":1,"title":"Effective Java","author":"Joshua Bloch"}
{"detail":"No book with id 9","status":404,"title":"Book not found","bookId":9}
{"detail":"Invalid API version: '3.0.0'.","status":400,"title":"Bad Request"}
```

With no header, the default version `1.0` applied. Version `3.0` was parsed as `3.0.0` and rejected with 400,
in the same `application/problem+json` format as the domain error, because `spring.mvc.problemdetails.enabled`
is on. There is no `type` field: Framework 7 leaves it unset, which RFC 9457 reads as `about:blank`.

## Practise it

**Practice:** Add a `POST /books` endpoint, version `2.0`, taking a `@Valid` record with `@NotBlank title`. Add
`spring-boot-starter-validation`, post a blank title, and make the 400 response list the field errors in a
`ProblemDetail` property. Then remove `spring.mvc.apiversion.default` and explain the response to a request
with no `API-Version` header.

## References
- [Spring Framework: API versioning in Spring MVC](https://docs.spring.io/spring-framework/reference/web/webmvc-versioning.html)
- [Spring Framework: error responses (ProblemDetail)](https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-ann-rest-exceptions.html)
- [Spring Framework: REST clients](https://docs.spring.io/spring-framework/reference/integration/rest-clients.html)
- [Spring Boot: calling REST services](https://docs.spring.io/spring-boot/reference/io/rest-client.html)
