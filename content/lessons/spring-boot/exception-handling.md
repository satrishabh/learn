## Consistent error responses

Return consistent errors using Problem Details (RFC 9457, which replaced RFC 7807):

```java
@RestControllerAdvice
class ApiErrors {
    @ExceptionHandler(MethodArgumentNotValidException.class)
    ProblemDetail invalid(MethodArgumentNotValidException ex) {
        var pd = ProblemDetail.forStatus(HttpStatus.BAD_REQUEST);
        pd.setTitle("Validation failed");
        pd.setProperty("errors", ex.getFieldErrors().stream()
            .map(e -> e.getField() + ": " + e.getDefaultMessage()).toList());
        return pd;
    }
}
```

## REST design rules

**REST design rules**

- Nouns for resources: `/topics/{slug}/lessons`
- Correct status codes: 201 created, 204 no content, 404, 409 conflict, 422
- Paginate lists: `Pageable` with `?page=0&size=20&sort=title`
- Version when breaking: `/v2/...`
- Document with springdoc-openapi (`/swagger-ui.html`)