**Baseline:** Spring Boot 4.2.0 (Spring Framework 7.1), Java 21.
**Prerequisites:** *REST controllers and validation* and *Security, testing and observability*.

## What you will learn
You will turn every error your API returns into one predictable JSON shape, map domain exceptions to the right
status codes in one place, and apply a few design rules that keep an API easy to evolve.

## Problem Details (RFC 9457)
RFC 9457, which replaced RFC 7807, defines a standard error body served as `application/problem+json`:

| Member | Meaning |
|---|---|
| `type` | A URI naming the kind of problem. Clients switch on this, never on message text. |
| `title` | A short, fixed summary of that type |
| `status` | The HTTP status code, repeated in the body |
| `detail` | What went wrong in this case |
| `instance` | Optional: a URI for this occurrence |

You can add your own members, such as a list of field `errors`. Spring models the body as `ProblemDetail`.
Return one from a handler and Spring sets the status and content type. Never put stack traces, SQL or class
names in `detail`: they help attackers more than clients.

## One place for errors
Services throw **domain exceptions** such as `LessonNotFoundException`. They know nothing about HTTP, so a
Kafka consumer can call them too. One `@RestControllerAdvice` maps each exception to a problem detail.

Extend `ResponseEntityExceptionHandler` in that advice. It already turns Spring MVC's own exceptions (malformed
JSON, a wrong HTTP method, an unsupported content type, failed `@Valid` checks) into problem details, so
*every* error has the same shape. Two traps:

- To customise one of those built-in cases, **override** its method, such as `handleMethodArgumentNotValid`.
  Adding `@ExceptionHandler(MethodArgumentNotValidException.class)` as well makes startup fail with
  "Ambiguous @ExceptionHandler method mapped".
- A catch-all `@ExceptionHandler(Exception.class)` also catches exceptions you didn't mean to handle, such as
  the `AccessDeniedException` from method security, and turns a 403 into a 500. Log unexpected errors and
  return a generic 500, but let security exceptions through: declare the handler `throws Exception` and start
  it with `if (ex instanceof AccessDeniedException || ex instanceof AuthenticationException) throw ex;`, so
  Spring Security's own handling still answers 401 or 403.

Without an advice of your own, `spring.mvc.problemdetails.enabled=true` makes Spring Boot register one for the
built-in exceptions.

## API design rules
- **Resources are nouns**, nested where they belong: `/topics/{slug}/lessons`. The HTTP method is the verb.
- **Status codes:** `201` with a `Location` header after a create, `204` when there is no body, `400` for input
  that fails validation, `404` when it doesn't exist, `409` for a conflict such as a duplicate slug. Some teams
  use `422` for well-formed but invalid input. Choose one and document it.
- **Paginate every list.** A `Pageable` parameter reads `?page=0&size=20&sort=title`. Lower
  `spring.data.web.pageable.max-page-size` from its default of 2000, and set
  `spring.data.web.pageable.serialization-mode=via-dto` so the page JSON has a stable shape.
- **Version only for breaking changes.** Adding a field isn't breaking; renaming one is. Spring Framework 7 has
  built-in versioning: set `spring.mvc.apiversion.use.header=API-Version` and
  `spring.mvc.apiversion.default=1`, then map `@GetMapping(path = "/{slug}", version = "2")`. An unsupported
  version gets a 400 problem detail.
- **Document the contract.** `springdoc-openapi-starter-webmvc-ui` (version 3.x for Spring Boot 4) generates
  `/v3/api-docs` and serves Swagger UI at `/swagger-ui.html`.

## Worked example
Generate a project with **Spring Web** and **Validation**. Save as `src/main/java/com/example/errors/Lessons.java`:

```java
package com.example.errors;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import java.net.URI;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.http.*;
import org.springframework.stereotype.Service;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.context.request.WebRequest;
import org.springframework.web.servlet.mvc.method.annotation.ResponseEntityExceptionHandler;

record Lesson(String slug, String title) {}

record LessonRequest(@NotBlank @Pattern(regexp = "[a-z0-9-]+") String slug, @NotBlank String title) {}

class LessonNotFoundException extends RuntimeException {
    LessonNotFoundException(String slug) { super("No lesson with slug '" + slug + "'"); }
}

class DuplicateSlugException extends RuntimeException {
    DuplicateSlugException(String slug) { super("A lesson with slug '" + slug + "' already exists"); }
}

@Service
class LessonService {
    private final Map<String, Lesson> lessons = new ConcurrentHashMap<>(
        Map.of("rest-controllers", new Lesson("rest-controllers", "REST controllers and validation")));

    Lesson find(String slug) {
        Lesson lesson = lessons.get(slug);
        if (lesson == null) throw new LessonNotFoundException(slug);
        return lesson;
    }

    Lesson create(LessonRequest request) {
        Lesson lesson = new Lesson(request.slug(), request.title());
        if (lessons.putIfAbsent(lesson.slug(), lesson) != null) throw new DuplicateSlugException(lesson.slug());
        return lesson;
    }
}

@RestController
@RequestMapping("/lessons")
class LessonController {
    private final LessonService service;

    LessonController(LessonService service) { this.service = service; }

    @GetMapping("/{slug}")
    Lesson get(@PathVariable String slug) { return service.find(slug); }

    @PostMapping
    ResponseEntity<Lesson> create(@Valid @RequestBody LessonRequest request) {
        Lesson lesson = service.create(request);
        return ResponseEntity.created(URI.create("/lessons/" + lesson.slug())).body(lesson);
    }
}

@RestControllerAdvice
class ApiErrors extends ResponseEntityExceptionHandler {   // Spring MVC's own errors become problem details too

    @ExceptionHandler(LessonNotFoundException.class)
    ProblemDetail notFound(LessonNotFoundException ex) {
        return problem(HttpStatus.NOT_FOUND, "lesson-not-found", "Lesson not found", ex);
    }

    @ExceptionHandler(DuplicateSlugException.class)
    ProblemDetail conflict(DuplicateSlugException ex) {
        return problem(HttpStatus.CONFLICT, "duplicate-slug", "Duplicate slug", ex);
    }

    private ProblemDetail problem(HttpStatus status, String type, String title, Exception ex) {
        ProblemDetail pd = ProblemDetail.forStatusAndDetail(status, ex.getMessage());
        pd.setType(URI.create("https://learn.sarvaikam.com/problems/" + type));
        pd.setTitle(title);
        return pd;
    }

    @Override   // the base class already handles this exception, so override instead of adding a handler
    protected ResponseEntity<Object> handleMethodArgumentNotValid(MethodArgumentNotValidException ex,
            HttpHeaders headers, HttpStatusCode status, WebRequest request) {
        ProblemDetail pd = ex.getBody();     // already a 400 problem detail
        pd.setTitle("Validation failed");
        pd.setProperty("errors", ex.getFieldErrors().stream()
            .map(e -> e.getField() + ": " + e.getDefaultMessage()).sorted().toList());
        return handleExceptionInternal(ex, pd, headers, status, request);
    }
}
```

Run `./mvnw spring-boot:run`, then:

```bash
J='Content-Type: application/json'
curl -s localhost:8080/lessons/kafka; echo
curl -s localhost:8080/lessons -H "$J" -d '{"slug":"rest-controllers","title":"Again"}'; echo
curl -s localhost:8080/lessons -H "$J" -d '{"slug":"Bad Slug","title":""}'; echo
curl -s localhost:8080/lessons -H "$J" -d '{"slug":'; echo
```

Expected output:

```text
{"detail":"No lesson with slug 'kafka'","status":404,"title":"Lesson not found","type":"https://learn.sarvaikam.com/problems/lesson-not-found"}
{"detail":"A lesson with slug 'rest-controllers' already exists","status":409,"title":"Duplicate slug","type":"https://learn.sarvaikam.com/problems/duplicate-slug"}
{"detail":"Invalid request content.","status":400,"title":"Validation failed","errors":["slug: must match \"[a-z0-9-]+\"","title: must not be blank"]}
{"detail":"Failed to read request","status":400,"title":"Bad Request"}
```

The last request never reached your code: the JSON was cut off, and the base class answered in the same shape.

## Practice and self-review
- Add `@ExceptionHandler(MethodArgumentNotValidException.class)` to `ApiErrors` and restart. Read the error.
- Write a `@WebMvcTest` that asserts the 409 response has content type `application/problem+json`.
- Add `GET /lessons?page=0&size=5` with a `Pageable` parameter. What should happen when a client asks for `size=100000`?
- A client parses `detail` to decide whether to retry. Which member should it use instead, and why?

## References
- [RFC 9457: Problem Details for HTTP APIs](https://www.rfc-editor.org/rfc/rfc9457)
- [Spring Framework: error responses](https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-ann-rest-exceptions.html)
- [Spring Framework: API versioning](https://docs.spring.io/spring-framework/reference/web/webmvc-versioning.html)
- [springdoc-openapi](https://springdoc.org/)
