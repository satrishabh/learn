**Baseline:** a 45 to 60 minute system design round; Spring Boot 4.2.0 and Spring AI 2.1.0 (GA November 2026),
PostgreSQL with pgvector; the worked example runs on Java 21. **Prerequisites:** the System Design Interviews
track (steps 1 to 8), the Vector Databases track (steps 2 to 4) and the LLMs track (steps 3, 5 and 7).

The prompt: **"Design an assistant that answers employees' questions from our 2 million internal documents, with
citations."** This lesson runs the design end to end in interview order, then the questions that follow it.

## 1. Requirements (5 minutes)

Ask, then write them down.

- **Functional:** ask a question and get a streamed answer with citations; give feedback; new and changed documents
  are searchable within 15 minutes; deleted ones disappear; **users only see what they may read**.
- **Non-functional:** time to first token under 2 s at p95; 99.9% availability; data stays in-region; every answer
  is auditable (question, retrieved chunk ids, model and prompt version); a monthly cost budget.
- **Out of scope for now:** agents that take actions, and fine-tuning.

## 2. Estimates (5 minutes)

State assumptions and round. With 50,000 employees, 20% active and 5 questions each, that's 50,000 questions a day,
about 1.7 per second over an 8-hour day, and about 5 at a 3x peak. Low QPS. The cost and latency are in the **model
tokens**, not the web tier: six 400-token chunks plus 550 tokens of instructions is about 3,000 input tokens per
question, or roughly 150 million a day. With 5 chunks per document, the index holds 10 million chunks: about 41 GB of
raw 1,024-dimension float32 vectors, before index overhead. The worked example computes these.

Cost is `input tokens × input price + output tokens × output price`, per model. Never quote prices from memory:
read them from the provider's page and put them in the formula.

## 3. API (3 minutes)

- `POST /v1/answers` with `{question, conversationId}`; streams server-sent events: tokens, then
  `{citations, answerId}`.
- `POST /v1/answers/{id}/feedback` with a rating and a reason.
- Ingestion is event-driven: source systems publish `document.changed` and `document.deleted`.

## 4. Architecture (15 minutes)

```text
 sources --events--> [ingest workers] --> parse --> chunk --> embed --> [PostgreSQL: chunks, tsvector, pgvector, ACLs]
                                                                              ^
 user --> [gateway: auth, rate limit] --> [answer service] --> hybrid retrieval (keyword + vector, ACL filter)
                                              |                    --> RRF --> re-rank top 50 --> top 6
                                              +--> prompt + citations --> [model gateway] --> guardrails --> stream
                                              +--> traces, token metrics, audit log --> evaluation loop
```

**Ingestion.** Workers consume change events from a queue. Parse (Spring AI's `TikaDocumentReader`), split
(`TokenTextSplitter`), embed in batches and **upsert idempotently**, keyed by document id, chunk number and content
hash, so replays don't duplicate. Store each chunk's ACL groups and document version as metadata. A delete event
removes every chunk of the document.

**Storage.** One PostgreSQL holds chunk text, a `tsvector` for keyword search, the pgvector embedding with an HNSW
index (`spring-ai-starter-vector-store-pgvector`), and metadata. One store means one transaction, one backup and one
ACL filter. Move to a dedicated search engine when scale or ranking features require it.

**Retrieval.** Run keyword and vector search in parallel, both filtered by the user's groups **inside the query**,
never after. Fuse with Reciprocal Rank Fusion (`k = 60`), re-rank the top 50 with a cross-encoder, keep 6. Spring
AI's `VectorStoreDocumentRetriever` takes a filter expression; for hybrid search, write a `DocumentRetriever` of your
own that fuses both lists, and plug it into a `RetrievalAugmentationAdvisor`.

**Generation.** A `ChatClient` behind your own port, with a versioned system prompt: answer only from the numbered
sources, cite them, say when they don't contain the answer. A model gateway owns timeouts, retries with backoff,
per-team rate limits, a fallback model and token accounting.

**Guardrails.** Treat retrieved text as data, not instructions (indirect prompt injection). Check that every
citation id was actually retrieved. Refuse when retrieval is empty or weak. Mask personal data in logs.

**Caching.** An exact-match answer cache keyed by normalised question, ACL group set and index version. Embedding
cache for repeated texts. Put stable content (instructions) first in the prompt to benefit from the provider's
prompt caching. Semantic caching across users is risky: similar questions can need different answers or
permissions.

**Evaluation loop.** A golden set of real questions with expected sources. In CI: recall@k and MRR for retrieval,
and faithfulness and relevance for answers (Spring AI's `FactCheckingEvaluator` and `RelevancyEvaluator` use a
judge model). In production: thumbs-down rate, refusal rate and citation clicks, sliced by source.

**Observability.** Spring AI emits Micrometer observations, including `gen_ai.client.token.usage` per call. Trace
each request through retrieval, re-ranking and generation, tagged with prompt and model version. Prompt content
isn't logged by default; keep it that way unless you have a reason and a retention policy.

## 5. Failure modes and scaling (10 minutes)

| Failure | Effect | Mitigation |
|---|---|---|
| Model provider slow or down | Requests pile up | Timeouts, bulkhead (semaphore) per provider, fallback model, clear error |
| Index lags behind sources | Stale answers | Lag metric on the queue; show document dates; reprocess on demand |
| ACL change not propagated | Data leak | ACL events with priority; filter at query time from the identity provider's groups |
| Retrieval misses (wrong chunking) | Confident wrong answers | Golden-set recall gate; inspect misses; tune chunking per source |
| Embedding model change | Old and new vectors incomparable | Re-embed into a new index version, then switch atomically |

The answer service is stateless and scales horizontally; on Java 21 or later, virtual threads hold thousands of
streaming calls cheaply. The limits are the provider's rate limits and the database: add read replicas for
retrieval, and partition by tenant if one tenant dominates.

## Starter questions

**Q: What is RAG, in one sentence?**
Retrieve the passages relevant to a question and put them in the prompt, so that the model answers from your data
and can cite it, rather than from what it memorised in training.

**Q: Why not fine-tune the model on the documents instead?**
Fine-tuning changes behaviour and style, and is an unreliable way to add facts. It can't cite sources, can't forget a deleted document,
can't enforce permissions per user, and needs retraining for each change.

**Q: What is hybrid search?**
Keyword search (BM25 or full-text) and vector search run together and their rankings are fused. Keywords catch
identifiers like `ERR-4012`; vectors catch paraphrases.

## Beginner questions

**Q: Where do you enforce document permissions?**
In the retrieval query, as a filter on ACL metadata, so unauthorised chunks never leave the database. Filtering
after top-k can leak through the model and also returns too few results.

**Q: How do you choose chunk size?**
Start near a few hundred tokens with a little overlap, split on headings, and keep the title in each chunk. Then
let the golden set decide: compare recall@k and answer quality for two or three settings.

**Q: How do you handle a document that's updated?**
Re-chunk it, upsert the new chunks keyed by content hash, delete chunks that no longer exist, and bump its version.
Idempotent upserts let you replay events safely.

## Intermediate questions

**Q: Why fuse with RRF and not by adding scores?**
BM25 scores are unbounded and corpus-dependent, while cosine similarity is bounded. Adding them lets one scale
dominate. RRF uses only ranks, needs no tuning, and rewards documents that both retrievers rank well.

**Q: What does a cross-encoder re-ranker cost, and when is it worth it?**
One model call per query-passage pair, so only on the top 20 to 100 candidates. It's worth it when the golden set
shows the right chunk is retrieved but ranked too low to make the top 6.

**Q: How do you cut the token bill by half?**
Measure first: tokens by component. Then send fewer, better chunks (re-ranking), trim instructions, cache exact
repeats, route easy questions to a smaller model after proving it on the golden set, and cap output length.

## Final-round questions

**Q: Users report confident wrong answers since Tuesday. Walk me through it.**
Pull traces for the reported answers. Was the right chunk retrieved? If not, check what changed in ingestion,
chunking or the embedding model. If it was, check the prompt and model version deployed on Tuesday. Add the cases
to the golden set, roll back the change, and add a CI gate for that failure.

**Q: How would you add an agent that can file IT tickets?**
As a tool with a narrow, validated schema, run under the user's identity, with confirmation before any write,
idempotency keys, and an audit trail. Untrusted retrieved text must never be able to trigger the tool.

**Q: How do you prove the system is good enough to launch?**
Agree on metrics with the owners first: recall@6 on the golden set, faithfulness, refusal correctness and p95 time
to first token. Run a pilot group, compare against the old search, and set exit criteria before you start.

## Worked example

The estimates from step 2, and RRF on two small rankings. Save as `RagDesign.java`:

```java
import java.util.*;

public class RagDesign {
    // Reciprocal Rank Fusion: score(d) = sum over lists of 1 / (k + rank), ranks starting at 1.
    static List<String> rrf(int k, List<List<String>> rankings) {
        Map<String, Double> score = new HashMap<>();
        for (List<String> ranking : rankings) {
            for (int i = 0; i < ranking.size(); i++) {
                score.merge(ranking.get(i), 1.0 / (k + i + 1), Double::sum);
            }
        }
        return score.entrySet().stream()
                .sorted(Map.Entry.<String, Double>comparingByValue().reversed()
                        .thenComparing(Map.Entry.comparingByKey()))
                .map(e -> String.format(Locale.ROOT, "%s=%.4f", e.getKey(), e.getValue()))
                .toList();
    }

    public static void main(String[] args) {
        // Assumptions stated in the interview, not facts.
        long employees = 50_000, questionsPerDay = employees * 20 / 100 * 5;   // 20% active, 5 questions each
        double busySeconds = 8 * 3600, peakFactor = 3;
        int chunks = 6, tokensPerChunk = 400, promptOverhead = 550, outputTokens = 300;
        long documents = 2_000_000, chunksPerDocument = 5, dimensions = 1024;

        double averageQps = questionsPerDay / busySeconds;
        long inputTokens = chunks * tokensPerChunk + promptOverhead;
        long totalChunks = documents * chunksPerDocument;
        double vectorGb = totalChunks * dimensions * 4 / 1e9;              // float32, before index overhead

        System.out.printf(Locale.ROOT, "questions/day %,d%n", questionsPerDay);
        System.out.printf(Locale.ROOT, "average qps %.1f, peak qps %.1f%n", averageQps, averageQps * peakFactor);
        System.out.printf(Locale.ROOT, "input tokens/request %,d, output %,d%n", inputTokens, outputTokens);
        System.out.printf(Locale.ROOT, "tokens/day in %,d, out %,d%n", questionsPerDay * inputTokens, questionsPerDay * outputTokens);
        System.out.printf(Locale.ROOT, "chunks %,d, raw vectors %.0f GB%n", totalChunks, vectorGb);

        List<String> keyword = List.of("ERR-4012 runbook", "VPN setup", "Password policy");
        List<String> vector = List.of("VPN setup", "Remote access FAQ", "ERR-4012 runbook");
        System.out.println("fused " + rrf(60, List.of(keyword, vector)));
    }
}
```

Run `java RagDesign.java`. Expected output:

```text
questions/day 50,000
average qps 1.7, peak qps 5.2
input tokens/request 2,950, output 300
tokens/day in 147,500,000, out 15,000,000
chunks 10,000,000, raw vectors 41 GB
fused [VPN setup=0.0325, ERR-4012 runbook=0.0323, Remote access FAQ=0.0161, Password policy=0.0159]
```

"VPN setup" wins because both retrievers rank it highly, even though keyword search put the runbook first.

## Practise it

**Practice:** Redo this design for 500 tenants, each with its own documents and its own model budget. Change the
estimates, the ACL filter, the cache key and the rate limits, and say which tenant-isolation option you'd choose
(shared table with a tenant column, schema per tenant, or database per tenant) and why. Time yourself: 45 minutes.

## References
- [Spring AI: retrieval augmented generation](https://docs.spring.io/spring-ai/reference/api/retrieval-augmented-generation.html)
- [Spring AI: PGvector vector store](https://docs.spring.io/spring-ai/reference/api/vectordbs/pgvector.html)
- [Spring AI: evaluation testing](https://docs.spring.io/spring-ai/reference/api/testing.html)
- [Lewis et al., Retrieval-Augmented Generation for Knowledge-Intensive NLP Tasks (arXiv)](https://arxiv.org/abs/2005.11401)
