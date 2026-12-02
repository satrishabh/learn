**Baseline:** Java 21 (JDK HTTP server and `java.net.http.HttpClient`, no libraries). **Prerequisites:** "Frontend
foundations for Java developers" and "Spring services, security and operations".

## What you will learn
This capstone joins the browser client to the Java task service. You will pin down the API contract, including
its errors, make retries and double clicks safe, and design a delivery pipeline that proves each deployment works
and can be rolled back.

## Agree the contract first
The frontend and the service are built separately, so the **contract** is what keeps them together. Write it
down, ideally as an OpenAPI document both sides test against:

- **Resources and methods:** `GET /api/tasks` lists, `POST /api/tasks` creates, `GET /api/tasks/{id}` reads one.
- **Status codes:** `201` with a `Location` header for a create, `400` for invalid input, `401` when the caller
  isn't authenticated or the token has expired, `403` when they are authenticated but not allowed, `404`, `409`
  for a conflict.
- **One error shape** for every failure. RFC 9457 **problem details** (`application/problem+json`) is the
  standard: `type`, `title`, `status`, `detail`, plus your own fields such as a list of invalid fields. Spring
  supports it through `ProblemDetail`. Never send stack traces.
- **Pagination:** a maximum page size, a stable sort with a unique tie-breaker, and either `total` or a cursor for
  the next page. Return an empty `items` array, not `404`, when nothing matches.

API tests must cover the rejections as carefully as the successes: no token, another user's task, invalid input,
an empty list.

## Failures the client must survive
The frontend from "Frontend foundations" already has loading, empty, success and error states. Now connect each
one to a real failure:

- **Expired session:** a `401` sends the user to sign in again, and keeps what they had typed.
- **API unavailable or slow:** set a timeout, show an error with a retry button, and retry `GET`s automatically
  with backoff. Don't retry a `POST` blindly.
- **Duplicate submissions:** disabling the button after a click helps, but networks retry too. The client sends
  an `Idempotency-Key` header, a random UUID generated once per form submission and reused on every retry. The
  server performs the action once per key and returns the same result for repeats. In production, store keys per
  user with an expiry, and reject a reused key that arrives with a different body.
- **Different origins:** if the frontend is served from another origin, the browser enforces CORS. Allow exactly
  your frontend's origin, or serve both under one domain through a reverse proxy.
- **Real-time updates** over WebSockets or server-sent events need the same checks as HTTP: authenticate the
  connection, authorise each subscription, and reload the current state after reconnecting.

## A delivery pipeline you can trust
1. **Build once.** On every push, build both applications, run unit tests, and produce versioned artifacts, such
   as container images tagged with the commit SHA.
2. **Deploy to a test environment**, applying database migrations with Flyway or Liquibase.
3. **Run API checks** against that deployment: the contract tests and a smoke test of the critical path.
4. **Promote the same artifact** to production. Don't rebuild it, because a rebuild is a different artifact.
5. **Verify** after the release: readiness checks pass, error rates and latency stay normal, and the frontend
   reports the API version it reached.

**Rollback** means redeploying the previous artifact. That only works if the database still suits the old
version, so migrations follow **expand and contract**: add the new column first, release code that writes both,
and drop the old column in a later release. Keep secrets and environment-specific URLs in runtime configuration,
never in the frontend bundle or the image.

## Worked example
This single file starts a tiny task API on a free port, then runs the checks a pipeline would run against a fresh
deployment. A real service uses Spring and Jackson. Here, the JDK keeps the example dependency-free. Save as
`TaskApiCheck.java`.

```java
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;
import java.io.IOException;
import java.net.InetSocketAddress;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ConcurrentSkipListMap;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicLong;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** A tiny task API with a fixed contract, and the checks a pipeline would run against it. */
public class TaskApiCheck {
    static final String VERSION = "1.4.0+abc1234";   // build version and commit, set by the pipeline
    static final Map<Long, String> tasks = new ConcurrentSkipListMap<>();
    static final Map<String, Long> byIdempotencyKey = new ConcurrentHashMap<>();
    static final AtomicLong nextId = new AtomicLong(1);
    static final Pattern TITLE = Pattern.compile("\"title\"\\s*:\\s*\"([^\"\\\\]*)\"");

    // ---------- server side ----------

    static void send(HttpExchange ex, int status, String type, String body) throws IOException {
        byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
        ex.getResponseHeaders().set("Content-Type", type);
        ex.sendResponseHeaders(status, bytes.length);
        try (var out = ex.getResponseBody()) {
            out.write(bytes);
        }
    }

    /** Every error has the same shape: RFC 9457 problem details. */
    static void problem(HttpExchange ex, int status, String title, String detail) throws IOException {
        send(ex, status, "application/problem+json", """
                {"type":"about:blank","title":"%s","status":%d,"detail":"%s"}""".formatted(title, status, detail));
    }

    static String taskJson(long id) {
        return "{\"id\":%d,\"title\":\"%s\",\"done\":false}".formatted(id, tasks.get(id));
    }

    static void handleTasks(HttpExchange ex) throws IOException {
        switch (ex.getRequestMethod()) {
            case "GET" -> {
                var items = tasks.keySet().stream().map(TaskApiCheck::taskJson).toList();
                send(ex, 200, "application/json",
                        "{\"items\":" + items + ",\"total\":" + items.size() + "}");
            }
            case "POST" -> {
                if (!"Bearer demo-token".equals(ex.getRequestHeaders().getFirst("Authorization"))) {
                    problem(ex, 401, "Unauthorized", "a valid bearer token is required");
                    return;
                }
                String body = new String(ex.getRequestBody().readAllBytes(), StandardCharsets.UTF_8);
                Matcher m = TITLE.matcher(body);
                String title = m.find() ? m.group(1).strip() : "";
                if (title.isEmpty() || title.length() > 100) {
                    problem(ex, 400, "Bad Request", "title must be 1 to 100 characters");
                    return;
                }
                String key = ex.getRequestHeaders().getFirst("Idempotency-Key");
                long id = key == null
                        ? create(title)
                        : byIdempotencyKey.computeIfAbsent(key, k -> create(title)); // once per key
                ex.getResponseHeaders().set("Location", "/api/tasks/" + id);
                send(ex, 201, "application/json", taskJson(id));
            }
            default -> problem(ex, 405, "Method Not Allowed", ex.getRequestMethod() + " is not supported");
        }
    }

    static long create(String title) {
        long id = nextId.getAndIncrement();
        tasks.put(id, title);
        return id;
    }

    // ---------- client side: the checks a pipeline runs after each deployment ----------

    static HttpResponse<String> call(HttpClient client, HttpRequest.Builder request) throws Exception {
        return client.send(request.build(), HttpResponse.BodyHandlers.ofString());
    }

    static void check(String name, HttpResponse<String> response) {
        System.out.printf("%-26s %d %s%n", name, response.statusCode(), response.body());
    }

    public static void main(String[] args) throws Exception {
        HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/api/version", ex -> send(ex, 200, "application/json",
                "{\"version\":\"" + VERSION + "\"}"));
        server.createContext("/api/tasks", TaskApiCheck::handleTasks);
        server.setExecutor(Executors.newVirtualThreadPerTaskExecutor());
        server.start();

        String base = "http://127.0.0.1:" + server.getAddress().getPort();
        try (HttpClient client = HttpClient.newHttpClient()) {
            HttpRequest.Builder post = HttpRequest.newBuilder(URI.create(base + "/api/tasks"))
                    .header("Content-Type", "application/json");

            check("version", call(client, HttpRequest.newBuilder(URI.create(base + "/api/version"))));
            check("empty list", call(client, HttpRequest.newBuilder(URI.create(base + "/api/tasks"))));
            check("no token", call(client, post.copy()
                    .POST(HttpRequest.BodyPublishers.ofString("{\"title\":\"Write tests\"}"))));
            check("blank title", call(client, post.copy().header("Authorization", "Bearer demo-token")
                    .POST(HttpRequest.BodyPublishers.ofString("{\"title\":\"  \"}"))));

            HttpRequest.Builder create = post.copy().header("Authorization", "Bearer demo-token")
                    .header("Idempotency-Key", "6f1c0a52-create-1")
                    .POST(HttpRequest.BodyPublishers.ofString("{\"title\":\"Write tests\"}"));
            check("create", call(client, create.copy()));
            check("same request, retried", call(client, create.copy()));
            check("list", call(client, HttpRequest.newBuilder(URI.create(base + "/api/tasks"))));
        } finally {
            server.stop(0);
        }
    }
}
```

Compile with `javac --release 21 TaskApiCheck.java`, then run `java TaskApiCheck`. Expected output:

```text
version                    200 {"version":"1.4.0+abc1234"}
empty list                 200 {"items":[],"total":0}
no token                   401 {"type":"about:blank","title":"Unauthorized","status":401,"detail":"a valid bearer token is required"}
blank title                400 {"type":"about:blank","title":"Bad Request","status":400,"detail":"title must be 1 to 100 characters"}
create                     201 {"id":1,"title":"Write tests","done":false}
same request, retried      201 {"id":1,"title":"Write tests","done":false}
list                       200 {"items":[{"id":1,"title":"Write tests","done":false}],"total":1}
```

The retried request carried the same `Idempotency-Key`, so it returned task 1 again instead of creating task 2.
`computeIfAbsent` makes "check the key, then create" one atomic step, as in the collections lab. The `version`
check is how a pipeline proves that the deployed frontend reaches the API build it expects.

## Practice and self-review
- Remove the `Idempotency-Key` header from `create` and run again. What does `list` show, and what would a user
  see after a double click?
- Send the same key with a different title. What comes back? Change the server to answer `422` instead.
- Add `page` and `size` query parameters to `GET /api/tasks`, with a maximum size of 50, and a check that page 2
  of an empty list returns an empty `items` array.
- Point the task dashboard from the frontend lesson at your Spring service. Test an expired token, a stopped API
  and an empty list, and confirm that each one shows a clear state.
- Write your release and rollback steps for a change that renames the `title` column. Which release drops the old
  column?

## References
- [RFC 9457: Problem details for HTTP APIs](https://www.rfc-editor.org/rfc/rfc9457)
- [`java.net.http.HttpClient` (Java 21 API)](https://docs.oracle.com/en/java/javase/21/docs/api/java.net.http/java/net/http/HttpClient.html)
- [OpenAPI Specification](https://spec.openapis.org/oas/latest.html)
- [MDN: Cross-origin resource sharing (CORS)](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CORS)
