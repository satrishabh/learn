**Baseline:** Spring AI 2.1.0 on Spring Boot 4.2.x; PGvector settings as in the Spring AI 2.1 reference. The worked example runs on Java 21 with a stub embedding model. **Prerequisites:** step 2 of this topic. The Vector Databases topic explains embeddings, similarity and ANN indexes; this lesson applies them in Spring AI.

## The two interfaces

**`EmbeddingModel`** turns text into a vector: `float[] embed(String text)`, a batch `embed(List<String>)`, and `dimensions()`. Starters cover OpenAI, Google GenAI, Mistral AI, Ollama, Bedrock, ONNX Transformers (a local model inside the JVM) and others.

**`VectorStore`** extends `DocumentWriter` and `VectorStoreRetriever`: `add(List<Document>)` embeds and stores, `delete(...)` takes ids or a filter, `similaritySearch(SearchRequest)` searches, and `getNativeClient()` exposes the underlying client. A `Document` holds text (or media), metadata, an id and, after a search, a score. The 2.1 reference lists about twenty stores, from PGvector, Elasticsearch, Redis and MongoDB Atlas to Qdrant, Weaviate, Pinecone and S3 Vectors. `SimpleVectorStore` is in-memory, "good only for testing purposes".

## Searching

`SearchRequest.builder()` takes `query`, `topK` (default 4), `similarityThreshold` (default 0.0, which accepts everything) and `filterExpression`, as the worked example shows.

The **filter expression** is a portable, SQL-like language over metadata: `==`, `!=`, `>`, `>=`, `<`, `<=`, `AND`/`&&`, `OR`/`||`, `IN`, `NIN`, `NOT`, `IS NULL` and `IS NOT NULL`. Each store translates it to its native query. `FilterExpressionBuilder` builds the same thing type-safely: `b.and(b.eq("genre", "drama"), b.gte("year", 2020)).build()`.

Filters are your **access control** in RAG: put tenant and visibility in metadata at ingestion and filter on them at query time. Never rely on the prompt to hide documents.

## PGvector in Spring AI

The `spring-ai-starter-vector-store-pgvector` starter needs PostgreSQL with the `vector`, `hstore` and `uuid-ossp` extensions. Key properties and their defaults:

| Property | Default |
|---|---|
| `spring.ai.vectorstore.pgvector.index-type` | `HNSW` (also `IVFFLAT`, and `NONE` for exact search) |
| `spring.ai.vectorstore.pgvector.distance-type` | `COSINE_DISTANCE` |
| `spring.ai.vectorstore.pgvector.initialize-schema` | `false` (it used to be on by default) |

Traps: pgvector's HNSW and IVFFlat indexes accept at most **2,000 dimensions** for the `vector` type (half-precision indexing raises that to 4,000), and changing dimensions means re-creating the table. In production, own the schema with Flyway or Liquibase.

## The ETL pipeline

Ingestion is three functional interfaces:

- **`DocumentReader`** is a `Supplier<List<Document>>`: text, JSON, Markdown, PDF (by page or by paragraph), Tika (Office formats) and HTML readers.
- **`DocumentTransformer`** is a `Function<List<Document>, List<Document>>`: `TokenTextSplitter`, and LLM-based keyword and summary enrichers.
- **`DocumentWriter`** is a `Consumer<List<Document>>`. Every `VectorStore` is one.

So a pipeline is `vectorStore.accept(splitter.apply(reader.get()))`.

`TokenTextSplitter` is configured with `TokenTextSplitter.builder()` (the constructors are deprecated). Defaults: 800-token chunks, no overlap (`withChunkOverlap(n)` sets one), `CL100K_BASE` encoding, and chunks ended at punctuation where possible.

Embedding calls are batched by `TokenCountBatchingStrategy`: an 8191-token limit with a 10% reserve by default. It throws if one document alone exceeds the limit.

## Chunking strategy

No chunk size suits everything. Decide with your evaluation set (step 6):

- **Too large:** a chunk mixes topics, its embedding blurs, and every prompt carries irrelevant tokens.
- **Too small:** a chunk loses its context ("It expires after 15 minutes": what does?).
- **Follow the structure:** Markdown by heading, code by function, contracts by clause, with the heading path in metadata.
- **Overlap** helps answers that straddle a boundary, at the cost of storage and duplicate hits.

## Starter questions

**Q: What does an `EmbeddingModel` do?**
It maps text (or images, for multimodal models) to a fixed-length vector, so that similar meanings are close together. `embed("...")` returns a `float[]`, whichever provider is behind it.

**Q: What is the `VectorStore` abstraction?**
A portable interface to add documents (embedding them on the way in), delete them, and search with top-k, a threshold and a metadata filter. Each implementation translates that to its store's API.

**Q: What are the three stages of Spring AI's ETL pipeline?**
A `DocumentReader` (a `Supplier`) extracts documents, `DocumentTransformer`s (`Function`s) split and enrich them, and a `DocumentWriter` (a `Consumer`, such as any `VectorStore`) loads them.

## Beginner questions

**Q: How do you restrict search to one tenant's documents?**
Store `tenant` in metadata at ingestion and pass `filterExpression("tenant == 'acme'")` on every search, taking the tenant from the authenticated user, never from the prompt.

**Q: Why does `SearchRequest` have a similarity threshold, and what is the default?**
To drop weak matches. The default 0.0 accepts all, so an unanswerable question still gets four chunks, which invites hallucination. Tune it on real questions; scores differ between embedding models.

**Q: Which PDF reader would you use?**
`PagePdfDocumentReader` (one document per page) works on any PDF. `ParagraphPdfDocumentReader` splits by the PDF's catalogue, which gives better chunks but needs a PDF that has one.

## Intermediate questions

**Q: You switch embedding models. What must happen?**
Re-embed everything: vectors from different models can't be compared. Build the new index beside the old one, backfill, compare retrieval metrics, then switch reads.

**Q: HNSW or IVFFlat in PGvector?**
HNSW (the default) builds more slowly and uses more memory, but has the better speed-recall trade-off and no training step, so it works on an empty table. IVFFlat builds faster with less memory but queries less well. Measure recall@k against exact search either way.

**Q: Ingestion of a 900-page manual fails with a batching error. Why?**
A chunk or unsplit document exceeds the embedding input limit, so `TokenCountBatchingStrategy` throws. Split before writing, and make ingestion a resumable batch job with per-document error handling.

## Final-round questions

**Q: Design ingestion for 2 million documents that change daily.**
A Spring Batch job: read changed documents, split, embed in batches within rate limits, and upsert by a stable id built from source and chunk position. Delete removed chunks with a filter on source. Record the embedding model and splitter version in metadata, and make restarts idempotent.

**Q: Pgvector or a dedicated vector database?**
Pgvector if you already run PostgreSQL and want transactions, joins and one backup story. A dedicated store when scale or search features justify another system to operate. The abstraction makes a switch cheaper, not free: filter support and scores differ per store.

**Q: Retrieval returns the right document but the wrong chunk. What do you change?**
Chunking first: split on structure, keep headings with the chunk, or match small chunks but send their parent section to the prompt. Then try hybrid search and re-ranking (step 5). Measure each change with recall@k.

## Worked example

Extract, transform and load into `SimpleVectorStore`, then filtered searches, with a stub `EmbeddingModel` instead of a real one. The project is a Spring Boot 4.2 scaffold plus `spring-ai-vector-store` 2.1.0, `spring-boot-starter-test`, and a `logback-test.xml` that sets the root log level to `WARN`.

Save as `src/main/java/com/example/docs/ConceptEmbeddingModel.java`:

```java
package com.example.docs;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import org.springframework.ai.document.Document;
import org.springframework.ai.embedding.Embedding;
import org.springframework.ai.embedding.EmbeddingModel;
import org.springframework.ai.embedding.EmbeddingRequest;
import org.springframework.ai.embedding.EmbeddingResponse;

/** A deterministic test stand-in: words with the same meaning share a dimension, so "charged" matches "refund". */
public class ConceptEmbeddingModel implements EmbeddingModel {

    private static final Map<String, Integer> CONCEPTS = Map.ofEntries(
            Map.entry("refund", 0), Map.entry("charged", 0), Map.entry("payment", 0), Map.entry("invoice", 0),
            Map.entry("password", 1), Map.entry("login", 1), Map.entry("sign", 1),
            Map.entry("kafka", 2), Map.entry("consumer", 2), Map.entry("lag", 2),
            Map.entry("twice", 3), Map.entry("duplicate", 3), Map.entry("again", 3));

    @Override
    public EmbeddingResponse call(EmbeddingRequest request) {
        List<Embedding> embeddings = new ArrayList<>();
        List<String> texts = request.getInstructions();
        for (int i = 0; i < texts.size(); i++) {
            embeddings.add(new Embedding(embed(texts.get(i)), i));
        }
        return new EmbeddingResponse(embeddings);
    }

    @Override
    public float[] embed(String text) {
        float[] v = new float[5];                 // dimension 4: every other word, at low weight
        for (String word : text.toLowerCase().split("[^a-z]+")) {
            if (!word.isEmpty()) {
                Integer concept = CONCEPTS.get(word);
                if (concept != null) v[concept] += 1f;
                else v[4] += 0.2f;
            }
        }
        double norm = 0;
        for (float x : v) norm += x * x;
        for (int i = 0; i < v.length; i++) v[i] /= (float) Math.sqrt(norm);
        return v;
    }

    @Override
    public float[] embed(Document document) {
        return embed(document.getText());
    }
}
```

Save as `src/test/java/com/example/docs/IngestAndSearchTest.java`:

```java
package com.example.docs;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Test;
import org.springframework.ai.document.Document;
import org.springframework.ai.document.DocumentReader;
import org.springframework.ai.transformer.splitter.TokenTextSplitter;
import org.springframework.ai.vectorstore.SearchRequest;
import org.springframework.ai.vectorstore.SimpleVectorStore;
import org.springframework.ai.vectorstore.VectorStore;

class IngestAndSearchTest {

    @Test
    void ingestThenSearchWithAMetadataFilter() {
        // Extract: a reader is a Supplier<List<Document>>.
        DocumentReader reader = () -> List.of(
                new Document("""
                        Refunds. If you were charged twice for one order, open a billing ticket. \
                        We refund the duplicate payment within five working days. \
                        Invoices are emailed after every payment.""",
                        Map.of("source", "billing.md", "audience", "learner")),
                new Document("Reset your password from the sign in page. Login links expire after fifteen minutes.",
                        Map.of("source", "accounts.md", "audience", "learner")),
                new Document("Runbook: if a Kafka consumer shows lag after a duplicate payment event, check the dead letter topic.",
                        Map.of("source", "runbook.md", "audience", "staff")));

        // Transform: tiny chunks so the split is visible (the default is 800 tokens).
        TokenTextSplitter splitter = TokenTextSplitter.builder()
                .withChunkSize(20)
                .withMinChunkSizeChars(10)
                .build();
        List<Document> chunks = splitter.apply(reader.get());
        for (Document chunk : chunks) {
            System.out.println("chunk from " + chunk.getMetadata().get("source") + ": " + chunk.getText());
        }

        // Load: a VectorStore is a DocumentWriter; it embeds each chunk.
        VectorStore store = SimpleVectorStore.builder(new ConceptEmbeddingModel()).build();
        store.accept(chunks);

        String question = "I was charged twice, can I get a refund?";
        for (String filter : List.of("audience == 'learner'", "audience == 'staff'")) {
            List<Document> hits = store.similaritySearch(SearchRequest.builder()
                    .query(question)
                    .topK(2)
                    .similarityThreshold(0.3)
                    .filterExpression(filter)
                    .build());
            System.out.println(filter + " -> " + hits.size() + " hit(s)");
            for (Document hit : hits) {
                System.out.printf("  %.2f %s: %s%n", hit.getScore(), hit.getMetadata().get("source"), hit.getText());
            }
        }
        assertThat(chunks).hasSizeGreaterThan(3);
    }
}
```

Run `mvn -q test`. Expected output:

```text
chunk from billing.md: Refunds. If you were charged twice for one order, open a billing ticket.
chunk from billing.md: We refund the duplicate payment within five working days. Invoices are emailed after every payment.
chunk from accounts.md: Reset your password from the sign in page. Login links expire after fifteen minutes.
chunk from runbook.md: Runbook: if a Kafka consumer shows lag after a duplicate payment event, check the dead letter topic
audience == 'learner' -> 2 hit(s)
  0.99 billing.md: We refund the duplicate payment within five working days. Invoices are emailed after every payment.
  0.85 billing.md: Refunds. If you were charged twice for one order, open a billing ticket.
audience == 'staff' -> 1 hit(s)
  0.57 runbook.md: Runbook: if a Kafka consumer shows lag after a duplicate payment event, check the dead letter topic
```

The first document became two chunks, each keeping its metadata. The staff filter excluded every learner chunk, whatever its score.

## Practise it

**Practice:** Add a `year` metadata key to the billing documents and return only 2026 ones. Then explain how you would delete every chunk of `billing.md` when the file is removed at source.

## References
- [Spring AI: Embeddings API](https://docs.spring.io/spring-ai/reference/api/embeddings.html)
- [Spring AI: Vector databases](https://docs.spring.io/spring-ai/reference/api/vectordbs.html)
- [Spring AI: ETL pipeline](https://docs.spring.io/spring-ai/reference/api/etl-pipeline.html)
- [Spring AI: PGvector](https://docs.spring.io/spring-ai/reference/api/vectordbs/pgvector.html)
