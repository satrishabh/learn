**Baseline:** Spring Boot 4.2.0 (Spring Framework 7.1), Java 21. **Prerequisites:** *Bootstrap a project*, with the **Validation** dependency added.

## What you will learn
How to map HTTP requests to Java methods, return correct status codes, and reject invalid input before it reaches business logic.

## Map requests to methods
`@RestController` writes return values to the response body as JSON. `@RequestMapping("/books")` sets a base path; `@GetMapping`, `@PostMapping`, `@PutMapping` and `@DeleteMapping` map methods. `@PathVariable` reads part of the path, `@RequestParam` reads a query parameter, and `@RequestBody` converts JSON into an object, often a record.

Return `ResponseEntity` when status or headers vary. `ResponseEntity.created(uri)` gives `201` with a `Location` header; `ResponseEntity.of(optional)` gives `200`, or `404` when empty.

## Validate at the boundary
Annotate the request record with constraints such as `@NotBlank` or `@Size`, and the parameter with `@Valid`. Spring checks them before your method runs and answers `400 Bad Request` on failure. By default the body is only `{"timestamp":"…","status":400,"error":"Bad Request","path":"/books"}`; which field failed, and why, appears only in the server log as a `MethodArgumentNotValidException`. A path variable that isn't a number, or JSON that doesn't parse, also gets a `400`. Shaping that error body is covered in *Global error handling and API design*. Use a separate request type, not your entity, so clients cannot set fields such as `id`.

## Keep controllers thin
A controller translates HTTP into a method call. Business rules belong in a `@Service`, which tests and message consumers can reuse without HTTP.

## Worked example
Save as `Books.java` next to `DemoApplication.java`:

```java
package com.example.demo;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import java.net.URI;
import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicLong;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Service;
import org.springframework.web.bind.annotation.*;

record Book(long id, String title, String author) {}

record BookRequest(@NotBlank String title, @NotBlank String author) {}

@Service
class BookService {
    private final Map<Long, Book> books = new ConcurrentHashMap<>();
    private final AtomicLong ids = new AtomicLong();

    Book create(BookRequest request) {
        Book book = new Book(ids.incrementAndGet(), request.title(), request.author());
        books.put(book.id(), book);
        return book;
    }

    Optional<Book> find(long id) {
        return Optional.ofNullable(books.get(id));
    }
}

@RestController
@RequestMapping("/books")
class BookController {
    private final BookService service;

    BookController(BookService service) {
        this.service = service;
    }

    @PostMapping
    ResponseEntity<Book> create(@Valid @RequestBody BookRequest request) {
        Book book = service.create(request);
        return ResponseEntity.created(URI.create("/books/" + book.id())).body(book);
    }

    @GetMapping("/{id}")
    ResponseEntity<Book> get(@PathVariable long id) {
        return ResponseEntity.of(service.find(id));
    }
}
```

Run `./mvnw spring-boot:run`, then:

```bash
curl -i localhost:8080/books -H 'Content-Type: application/json' -d '{"title":"Effective Java","author":"Joshua Bloch"}'
curl -i localhost:8080/books/99
curl -i localhost:8080/books -H 'Content-Type: application/json' -d '{"title":"","author":"Joshua Bloch"}'
```

Expected output, trimmed to the status lines and the created book:

```text
HTTP/1.1 201
Location: /books/1
{"id":1,"title":"Effective Java","author":"Joshua Bloch"}
HTTP/1.1 404
HTTP/1.1 400
```

## Practice and self-review
1. Add `GET /books?author=...` with `@RequestParam`.
2. Add `@Size(max = 200)` to `title` and test a longer title.
3. Add `DELETE /books/{id}` returning `204` or `404`.

## References
- [Spring Framework: annotated controllers](https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-controller.html)
