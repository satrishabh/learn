**Baseline:** Spring Boot 4.2.0 on Java 21, Spring AI 2.1.0 for the real-model adapter, Kubernetes `apps/v1`.
**Prerequisites:** the Spring Boot track, steps 2, 4 and 7; the Vector Databases track, step 4 (BM25).

Many Java AI loops include a take-home or a "walk me through something you built" round. This capstone is that
thing: a retriever you can explain line by line, a model behind an interface, a refusal path, tests that need no API
key, a container image and a Kubernetes manifest.

## The problem statement

Build a question-answering service over an internal handbook.

- `POST /ask` takes `{"question": "..."}` and returns `{"answer", "sources", "grounded"}`, citing its passages.
- With no evidence in the handbook, it says so and **doesn't call the model**. A blank question gets `400`.
- Tests and CI run with no network and no paid API key.
- It runs as a non-root container, behind liveness and readiness probes, and shuts down cleanly.

## Design decisions to defend

1. **A port for the model.** `AnswerModel` has one method. Production plugs in a Spring AI `ChatClient`; tests plug
   in a deterministic fake. Keep the port in your own types, so no provider class leaks into the service.
2. **BM25 before vectors.** An in-memory Okapi BM25 index has no dependencies and handles identifiers and error
   codes well. It misses synonyms and word forms: without stemming, "refund" and "refunds" are different terms. That
   is when you add embeddings and fuse the lists (lesson 3 of this track).
3. **A retrieval guardrail.** Below `docqa.min-score`, the service refuses before any model call. That saves money
   and removes the commonest cause of invented answers: a model asked to answer with nothing relevant in front of it.
4. **Configuration, not constants.** Operations can tune the threshold with `DOCQA_MINSCORE`, without a rebuild.

The production adapter, behind `@Profile("prod")`, is a few lines. Spring AI auto-configures a prototype
`ChatClient.Builder` to inject; `answer` returns `chat.prompt().system(rules).user(sourcesAndQuestion).call().content()`,
where the rules say to answer only from the numbered sources, cite their ids and admit when they don't contain the
answer. Give the client a timeout and log the model name and token usage of every call.

## Starter questions

**Q: What does BM25 score?**
Each query term found in a passage adds to its score, weighted by how rare the term is in the corpus (IDF).
Repeats help with diminishing returns (`k1`, often 1.2), and long passages are penalised (`b`, often 0.75).

**Q: Why put the model behind your own interface?**
To test retrieval, guardrails and citations without a network, and to change provider or framework in one class.
The trap is a port whose signature uses provider types: then nothing is really swappable.

**Q: Liveness or readiness: which may check the model provider?**
Only readiness. A failed readiness probe takes the pod out of the Service; a failed liveness probe restarts it. A
provider outage in liveness would restart every pod and fix nothing.

## Beginner questions

**Q: How do you test an LLM feature without an API key?**
Test the deterministic parts directly, and replace the model with a stub that records what it received.
`noEvidenceMeansNoModelCall` proves a behaviour, not a string. Judge answer quality separately, on a golden set
against the real model, outside the unit-test build.

**Q: Why return `grounded: false` with `200` rather than an error?**
"The handbook doesn't cover this" is a successful answer. A 4xx blames the client and a 5xx triggers retries and
alerts. The flag lets the UI show a different message, and lets you count refusals.

**Q: Why `DOCQA_MINSCORE` and not `DOCQA_MIN_SCORE`?**
Spring Boot's documented rule for environment variables replaces dots with underscores, removes dashes and
upper-cases, so `docqa.min-score` becomes `DOCQA_MINSCORE`. On Spring Boot 4.2, `DOCQA_MIN_SCORE` binds too, because
the mapper still accepts a legacy form with dashes turned into underscores. But that name also reads as
`docqa.min.score`, so use the documented form and check the result in the Actuator `configprops` endpoint.

## Intermediate questions

**Q: Why is a fixed BM25 threshold fragile?**
BM25 scores aren't normalised. They grow with the number of matching terms and shift when IDF and the average
length change with the corpus. Set the threshold from a golden set and re-check it as the corpus grows. In hybrid
search, fuse by rank (RRF), not by raw score.

**Q: What does the layered Dockerfile buy you?**
`extract --layers` splits the jar into dependencies, loader, snapshot dependencies and your classes. Copied in that
order, a code change rebuilds and pushes only the last, small layer. `USER 10001` means the process isn't root.

**Q: The `@SpringBootTest` takes seconds. Is that a problem?**
Not if few tests use it. Keep most tests plain JUnit, like `DocQaTest`, and use the full context only for wiring:
JSON, validation, the controller. Spring caches the context across test classes with the same configuration.

## Final-round questions

**Q: The handbook grows from 4 passages to 5 million. What changes?**
The index no longer fits in memory or is shared by replicas. Move keyword search to a search engine or PostgreSQL
full-text search, add a vector index and fuse the two, and make ingestion an asynchronous, versioned pipeline. The
port and the guardrail don't change, which is why you have them.

**Q: How do you roll out a prompt or model change safely?**
Version the prompt and model name as configuration. Run the golden set in CI and block on regressions in
groundedness, citation accuracy and refusal rate. Then canary it with the version tagged in traces, compare, and
keep a one-step rollback.

**Q: A pod gets `SIGTERM` during a 20-second model call. What happens?**
The `preStop` sleep lets the Service stop routing. Graceful shutdown waits up to
`spring.lifecycle.timeout-per-shutdown-phase` (30 s by default), and Kubernetes kills the pod at
`terminationGracePeriodSeconds`. Keep the model timeout inside that budget.

## Worked example

Generate a Spring Boot 4.2 project named `docqa` with **Spring Web**, **Validation** and **Actuator**. Save as
`src/main/java/com/example/docqa/DocQa.java`:

```java
package com.example.docqa;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.util.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.*;
import org.springframework.stereotype.Service;
import org.springframework.web.bind.annotation.*;

record Passage(String id, String text) {}
record Hit(Passage passage, double score) {}
record AskRequest(@NotBlank @Size(max = 500) String question) {}
record AskResponse(String answer, List<String> sources, boolean grounded) {}

interface AnswerModel {                 // the port: a Spring AI ChatClient in production, a fake here
    String answer(String question, List<Passage> context);
}

final class Bm25Retriever {             // Okapi BM25 with Lucene's always-positive IDF
    private static final double K1 = 1.2, B = 0.75;
    private static final Set<String> STOP = Set.of("a", "an", "and", "are", "can", "do", "does", "how",
            "i", "in", "is", "of", "on", "the", "to", "what", "who");
    private final List<Passage> docs;
    private final List<Map<String, Integer>> tfs = new ArrayList<>();
    private final Map<String, Integer> df = new HashMap<>();
    private final double avgLen;

    Bm25Retriever(List<Passage> docs) {
        this.docs = List.copyOf(docs);
        double total = 0;
        for (Passage p : this.docs) {
            Map<String, Integer> tf = new HashMap<>();
            tokens(p.text()).forEach(t -> tf.merge(t, 1, Integer::sum));
            tf.keySet().forEach(t -> df.merge(t, 1, Integer::sum));
            tfs.add(tf);
            total += length(tf);
        }
        avgLen = total / Math.max(1, this.docs.size());
    }

    static List<String> tokens(String text) {
        return Arrays.stream(text.toLowerCase(Locale.ROOT).split("[^a-z0-9]+"))
                .filter(t -> !t.isEmpty() && !STOP.contains(t)).toList();
    }

    private static int length(Map<String, Integer> tf) {
        return tf.values().stream().mapToInt(Integer::intValue).sum();
    }

    List<Hit> search(String query, int k) {
        List<Hit> hits = new ArrayList<>();
        for (int i = 0; i < docs.size(); i++) {
            Map<String, Integer> tf = tfs.get(i);
            double score = 0;
            for (String term : new LinkedHashSet<>(tokens(query))) {
                int f = tf.getOrDefault(term, 0);
                if (f == 0) continue;
                double idf = Math.log(1 + (docs.size() - df.get(term) + 0.5) / (df.get(term) + 0.5));
                score += idf * f * (K1 + 1) / (f + K1 * (1 - B + B * length(tf) / avgLen));
            }
            if (score > 0) hits.add(new Hit(docs.get(i), score));
        }
        hits.sort(Comparator.comparingDouble(Hit::score).reversed());
        return hits.subList(0, Math.min(k, hits.size()));
    }
}

final class ExtractiveFakeModel implements AnswerModel {   // deterministic: best-matching sentence
    @Override
    public String answer(String question, List<Passage> context) {
        Set<String> asked = new HashSet<>(Bm25Retriever.tokens(question));
        String best = "";
        long bestOverlap = -1;
        for (Passage p : context) {
            for (String sentence : p.text().split("(?<=\\.)\\s+")) {
                long overlap = Bm25Retriever.tokens(sentence).stream().distinct().filter(asked::contains).count();
                if (overlap > bestOverlap) { best = sentence + " [" + p.id() + "]"; bestOverlap = overlap; }
            }
        }
        return best;
    }
}

@Service
class QaService {
    static final String REFUSAL = "I can't answer that from the handbook.";
    private final Bm25Retriever retriever;
    private final AnswerModel model;
    private final double minScore;

    QaService(Bm25Retriever retriever, AnswerModel model, @Value("${docqa.min-score:1.0}") double minScore) {
        this.retriever = retriever;
        this.model = model;
        this.minScore = minScore;
    }

    AskResponse ask(String question) {
        List<Passage> context = retriever.search(question, 2).stream()
                .filter(h -> h.score() >= minScore)          // guardrail: no evidence, no model call
                .map(Hit::passage).toList();
        if (context.isEmpty()) return new AskResponse(REFUSAL, List.of(), false);
        return new AskResponse(model.answer(question, context), context.stream().map(Passage::id).toList(), true);
    }
}

@RestController
class AskController {
    private final QaService qa;
    AskController(QaService qa) { this.qa = qa; }

    @PostMapping("/ask")
    AskResponse ask(@Valid @RequestBody AskRequest request) { return qa.ask(request.question()); }
}

@Configuration
class DocQaConfig {
    @Bean
    Bm25Retriever retriever() {
        return new Bm25Retriever(List.of(
            new Passage("refunds", "Customers can request a refund within 30 days of purchase. "
                + "Refunds go back to the original payment method within 5 working days."),
            new Passage("expenses", "Submit expenses within 60 days, with a receipt. "
                + "Travel over 500 euros needs a manager's approval before booking."),
            new Passage("on-call", "Each engineer joins the on-call rota for one week per quarter."),
            new Passage("laptops", "Laptops are replaced every three years. Report a lost laptop at once.")));
    }

    @Bean
    @Profile("!prod")
    AnswerModel fakeModel() { return new ExtractiveFakeModel(); }
}
```

Fast unit tests with a lambda stub model. Save as `src/test/java/com/example/docqa/DocQaTest.java`:

```java
package com.example.docqa;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.Test;

class DocQaTest {
    final Bm25Retriever handbook = new DocQaConfig().retriever();
    final List<List<Passage>> seen = new ArrayList<>();
    final AnswerModel stub = (question, context) -> { seen.add(context); return "stub"; };

    @Test
    void rareTermOutweighsCommonTerm() {
        var r = new Bm25Retriever(List.of(new Passage("a", "service service restart"),
            new Passage("b", "kafka service lag"), new Passage("c", "service health")));
        assertThat(r.search("kafka service", 3)).first().extracting(h -> h.passage().id()).isEqualTo("b");
    }

    @Test
    void groundedAnswerSendsOnlyRetrievedContext() {
        var response = new QaService(handbook, stub, 1.0).ask("Does travel need approval?");
        assertThat(response.sources()).containsExactly("expenses");
        assertThat(seen).hasSize(1);
    }

    @Test
    void noEvidenceMeansNoModelCall() {
        var response = new QaService(handbook, stub, 1.0).ask("What is the capital of France?");
        assertThat(response.answer()).isEqualTo(QaService.REFUSAL);
        assertThat(seen).isEmpty();
    }
}
```

An API test through the full context. Save as `src/test/java/com/example/docqa/AskApiTest.java`:

```java
package com.example.docqa;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest
@AutoConfigureMockMvc
class AskApiTest {
    @Autowired MockMvc mvc;

    @Test
    void answersWithACitation() throws Exception {
        mvc.perform(post("/ask").contentType(MediaType.APPLICATION_JSON)
                .content("{\"question\":\"How long do I have to request a refund?\"}"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.sources[0]").value("refunds"));
    }

    @Test
    void blankQuestionIsABadRequest() throws Exception {
        mvc.perform(post("/ask").contentType(MediaType.APPLICATION_JSON).content("{\"question\":\" \"}"))
            .andExpect(status().isBadRequest());
    }
}
```

Save as `src/main/resources/application.properties`:

```properties
spring.application.name=docqa
docqa.min-score=1.0
spring.threads.virtual.enabled=true
```

`mvn test` reports `Tests run: 5, Failures: 0, Errors: 0, Skipped: 0`. Then run `mvn package`, and save this
`Dockerfile` in the project root:

```dockerfile
# Build the jar first (mvn -B package), then: docker build -t docqa:1.0.0 .
FROM eclipse-temurin:21-jre AS layers
WORKDIR /build
COPY target/docqa-0.0.1-SNAPSHOT.jar app.jar
RUN java -Djarmode=tools -jar app.jar extract --layers --launcher --destination /layers

FROM eclipse-temurin:21-jre
WORKDIR /app
COPY --from=layers /layers/dependencies/ ./
COPY --from=layers /layers/spring-boot-loader/ ./
COPY --from=layers /layers/snapshot-dependencies/ ./
COPY --from=layers /layers/application/ ./
USER 10001
EXPOSE 8080
ENTRYPOINT ["java", "-XX:MaxRAMPercentage=75", "org.springframework.boot.loader.launch.JarLauncher"]
```

Push the image, then deploy with `kubectl apply -f docqa.yaml`:

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: docqa
spec:
  replicas: 2
  selector:
    matchLabels:
      app: docqa
  template:
    metadata:
      labels:
        app: docqa
    spec:
      terminationGracePeriodSeconds: 45   # > preStop sleep + Spring's 30 s shutdown phase
      securityContext:
        runAsNonRoot: true
        runAsUser: 10001
      containers:
        - name: app
          image: ghcr.io/example/docqa:1.0.0
          ports:
            - containerPort: 8080
          env:
            - name: DOCQA_MINSCORE
              value: "1.0"
          resources:
            requests: { cpu: 250m, memory: 512Mi }
            limits: { memory: 512Mi }
          startupProbe:
            httpGet: { path: /actuator/health/liveness, port: 8080 }
            periodSeconds: 2
            failureThreshold: 30
          livenessProbe:
            httpGet: { path: /actuator/health/liveness, port: 8080 }
          readinessProbe:
            httpGet: { path: /actuator/health/readiness, port: 8080 }
            periodSeconds: 5
          lifecycle:
            preStop:
              exec: { command: ["sh", "-c", "sleep 5"] }
---
apiVersion: v1
kind: Service
metadata:
  name: docqa
spec:
  selector:
    app: docqa
  ports:
    - port: 80
      targetPort: 8080
```

To try it locally, run `java -jar target/docqa-0.0.1-SNAPSHOT.jar` and, from a second terminal:

```bash
J='Content-Type: application/json'
curl -s localhost:8080/ask -H "$J" -d '{"question":"How long do I have to request a refund?"}'; echo
curl -s localhost:8080/ask -H "$J" -d '{"question":"Does travel need approval?"}'; echo
curl -s localhost:8080/ask -H "$J" -d '{"question":"What is the capital of France?"}'; echo
curl -s -o /dev/null -w "%{http_code}\n" localhost:8080/ask -H "$J" -d '{"question":""}'
curl -s localhost:8080/actuator/health/readiness; echo
```

Expected output:

```text
{"answer":"Customers can request a refund within 30 days of purchase. [refunds]","sources":["refunds"],"grounded":true}
{"answer":"Travel over 500 euros needs a manager's approval before booking. [expenses]","sources":["expenses"],"grounded":true}
{"answer":"I can't answer that from the handbook.","sources":[],"grounded":false}
400
{"status":"UP"}
```

The first question matches "request" and "refund" but not "Refunds": without stemming, those are different terms.
The third never reaches the model.

## Practise it

**Practice:** Extend the capstone, with a test for each step. Add a stemmer or synonym list so that "refunds"
matches. Add a second retriever that returns a fixed ranked list (standing in for vectors) and fuse it with BM25
using Reciprocal Rank Fusion, `k = 60`. Count refusals with a Micrometer counter. Then explain each change aloud in
two minutes, as in a take-home review.

## References
- [Spring Boot: testing Spring Boot applications](https://docs.spring.io/spring-boot/reference/testing/spring-boot-applications.html)
- [Spring Boot: efficient container images](https://docs.spring.io/spring-boot/reference/packaging/container-images/dockerfiles.html)
- [Spring AI: the ChatClient API](https://docs.spring.io/spring-ai/reference/api/chatclient.html)
- [Kubernetes: liveness, readiness and startup probes](https://kubernetes.io/docs/tasks/configure-pod-container/configure-liveness-readiness-startup-probes/)
