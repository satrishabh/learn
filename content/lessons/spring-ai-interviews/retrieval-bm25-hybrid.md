**Baseline:** Java 21, standard library only; BM25 defaults as in Apache Lucene's `BM25Similarity`; Spring AI 2.1.0 and LangChain4j 1.24.1 for the framework notes. **Prerequisites:** steps 3 and 4 of this topic. The Vector Databases topic introduces hybrid search in Python; this lesson goes deeper, in Java.

## BM25, term by term

BM25 scores a document D for a query Q by summing over the query terms q:

```text
score(D, Q) = sum over q of  IDF(q) * f(q, D) * (k1 + 1) / ( f(q, D) + k1 * (1 - b + b * |D| / avgdl) )

IDF(q) = ln(1 + (N - n(q) + 0.5) / (n(q) + 0.5))        (Lucene's form; always positive)
```

Lucene (since 8.0) and therefore Elasticsearch and OpenSearch leave out the constant `(k1 + 1)` factor: their
score is `IDF(q) * f / (f + k1 * (1 - b + b * |D| / avgdl))`. Multiplying every score by the same constant
doesn't change the ranking, but don't expect an engine's `explain` output to match the textbook numbers.

- **f(q, D)**, term frequency: more occurrences score higher, but with **saturation**. `k1` controls how fast: at `k1 = 0` a term counts once whatever its frequency; larger `k1` keeps rewarding repeats for longer. Lucene's default is 1.2.
- **IDF**: N documents, n(q) of them contain q. Rare terms are worth more. A term in every document is worth almost nothing.
- **Length normalisation**: |D| is the document's length and avgdl the average. `b = 1` normalises fully, `b = 0` not at all. Lucene's default is 0.75. Without it, long documents win just by containing more words.

BM25 sees only **tokens**, so the analyser matters as much as the formula: tokenisation, lower-casing, stemming ("payments" to "payment") and stop words. Without stemming, "payment" doesn't match "payments", as the worked example shows.

## Dense, sparse and hybrid

| | Sparse (BM25) | Dense (embeddings) |
|---|---|---|
| Matches | Exact tokens: error codes, SKUs, names, versions | Meaning: paraphrases, synonyms, other languages |
| Misses | Synonyms ("paid" against "charged") | Rare exact tokens the model has seldom seen |
| Explainable | Yes: which terms matched, with what weight | Hardly |
| Infrastructure | Inverted index (Lucene, Elasticsearch, OpenSearch) | Vector index (HNSW, IVF) |

**Hybrid search** runs both and fuses the ranked lists. Adding raw scores fails: BM25 scores are unbounded and collection-dependent, while cosine similarity is between -1 and 1. Normalising (min-max) needs weights that drift as the data changes. **Reciprocal Rank Fusion** uses ranks only:

```text
RRF(d) = sum over each list containing d of 1 / (k + rank(d)),   ranks start at 1,   k = 60
```

k = 60 comes from Cormack, Clarke and Büttcher (SIGIR 2009). A document ranked well by both retrievers beats one ranked first by only one of them, and RRF needs no tuning.

## Re-ranking

An embedding model is a **bi-encoder**: query and document are encoded separately, so documents can be indexed in advance. A **cross-encoder** reads the query and one document together and outputs a relevance score: more accurate, but one model call per pair and nothing to precompute. So re-rank only the fused top 20 to 100, and keep the best few for the prompt.

## Where this lives in a Java stack

- **Spring AI's `VectorStore` is dense retrieval.** For BM25, query Lucene, Elasticsearch or OpenSearch yourself (or through `getNativeClient()`). PostgreSQL full-text ranking (`ts_rank`) is not BM25.
- **Spring AI 2.1:** wrap each retriever as a `DocumentRetriever`, and write a `DocumentJoiner` that applies RRF (the built-in `ConcatenationDocumentJoiner` only concatenates and deduplicates). For re-ranking, 2.1 adds `DecisionDocumentReranker`, which asks a decision model a yes/no relevance question per document, and the Qxotic jinfer integration provides `JinferDocumentPostProcessor`, which re-ranks with a local reranker model.
- **LangChain4j:** the default `DefaultContentAggregator` already performs two-stage RRF across queries and retrievers, and `ReRankingContentAggregator` re-ranks with a `ScoringModel`.

## Starter questions

**Q: What is BM25?**
A ranking function for keyword search, and the default similarity in Lucene-based engines. A document scores higher when it contains the query's terms, especially rare ones (IDF), with diminishing returns for repeats (`k1`) and a correction for document length (`b`).

**Q: Dense or sparse retrieval: what is the difference?**
Sparse retrieval matches tokens through an inverted index; dense retrieval compares embedding vectors. Sparse is exact and explainable but misses synonyms; dense matches meaning but can miss rare exact tokens such as error codes.

**Q: What is hybrid search?**
Running sparse and dense retrieval for the same query and merging the results, usually with Reciprocal Rank Fusion, so each covers the other's blind spots.

## Beginner questions

**Q: What do `k1` and `b` do, and what are the defaults?**
`k1` sets term-frequency saturation; `b` sets document-length normalisation. Lucene's defaults are `k1 = 1.2` and `b = 0.75`. Lower `b` for collections where length doesn't mean dilution (titles, short FAQs); tune both on a golden set, not by intuition.

**Q: Why not just add the BM25 score and the cosine similarity?**
They are on different scales: BM25 is unbounded and depends on the collection; cosine is bounded. The larger scale dominates, and the right weight changes as the corpus changes. RRF avoids scales altogether.

**Q: Why can a query with an error code fail with embeddings only?**
An embedding model may have seldom seen `ERR_TOKEN_EXPIRED`, so its vector is driven by the surrounding words, and documents about other errors or about tokens rank higher. BM25 matches the exact token, and it is rare, so its IDF is high.

## Intermediate questions

**Q: Walk through the IDF of a term that appears in every document.**
With Lucene's IDF, n = N gives ln(1 + 0.5 / (N + 0.5)), which is close to zero. Such a term barely changes the ranking. The classic Robertson-Spärck Jones form, ln((N - n + 0.5) / (n + 0.5)), would go negative; Lucene adds 1 inside the logarithm to keep it positive.

**Q: Where does the k = 60 in RRF come from, and does it matter?**
From the original RRF paper, where it worked well across collections. A smaller k gives more weight to the top ranks of each list, and a larger k flattens the differences. Most systems keep 60. Change it only if your evaluation shows a gain.

**Q: Your hybrid search returns two documents tied on RRF score. What then?**
Ties are common: first-and-second scores exactly the same as second-and-first. Break ties deterministically (by id), or better, let a re-ranker order the top candidates.

## Final-round questions

**Q: Design retrieval for a support assistant over tickets, runbooks and error catalogues.**
Analysers that keep identifiers intact (no splitting `ERR_TOKEN_EXPIRED`), stemming for prose. BM25 and dense retrieval in parallel, each top 50, fused with RRF, then a cross-encoder re-ranks to the top 5. Metadata filters for tenant and product in both retrievers. Measure recall@50 for the candidate stage and nDCG@5 after re-ranking (step 6), and track latency per stage.

**Q: The re-ranker improved quality but doubled latency. Options?**
Re-rank fewer candidates (compare recall at 20 and 50 first), use a smaller re-ranker, cache repeated queries, run the two retrievers concurrently, or skip re-ranking when the top result is far ahead. Each trades quality for speed, so each needs an evaluation run.

**Q: How would you add hybrid search to a Spring AI application without changing vector stores?**
Keep the vector store for dense retrieval. Add an OpenSearch or Elasticsearch index fed by the same ETL pipeline, with the same document ids and metadata. Implement two `DocumentRetriever`s and an RRF `DocumentJoiner`, and plug them into `RetrievalAugmentationAdvisor`. Ids that match across both stores are what make fusion and deduplication work.

## Worked example

BM25 implemented in full, cosine similarity over small hand-written vectors that stand in for a model's embeddings, and RRF over both. Save as `HybridSearch.java`.

```java
import java.util.*;
import java.util.stream.*;

public class HybridSearch {

    record Doc(String id, String text, double[] embedding) {}

    // Embeddings are hand-written stand-ins for a model's output, so the example runs offline.
    // Dimensions: [billing, auth, messaging, errors]
    static final List<Doc> DOCS = List.of(
            new Doc("d1", "Fix ERR_TOKEN_EXPIRED when the payment service calls the auth service", new double[] {0.3, 0.6, 0.0, 0.7}),
            new Doc("d2", "Refunds for duplicate card payments take five working days", new double[] {0.9, 0.0, 0.1, 0.1}),
            new Doc("d3", "Sign-in sessions time out after thirty minutes of inactivity", new double[] {0.0, 0.9, 0.0, 0.3}),
            new Doc("d4", "Kafka consumer lag on the payments topic: scaling consumers", new double[] {0.4, 0.0, 0.9, 0.1}),
            new Doc("d5", "Why was I charged twice? Duplicate charges and how we reverse them", new double[] {0.95, 0.0, 0.0, 0.05}));

    static List<String> tokens(String text) {
        return Arrays.stream(text.toLowerCase().split("[^a-z0-9_]+")).filter(t -> !t.isEmpty()).toList();
    }

    /** Okapi BM25 with Lucene's IDF: ln(1 + (N - df + 0.5) / (df + 0.5)). */
    static class Bm25 {
        final double k1, b, avgLen;
        final Map<String, Map<String, Integer>> tf = new LinkedHashMap<>();
        final Map<String, Integer> df = new HashMap<>();

        Bm25(List<Doc> docs, double k1, double b) {
            this.k1 = k1;
            this.b = b;
            for (Doc d : docs) {
                Map<String, Integer> counts = new HashMap<>();
                for (String t : tokens(d.text())) counts.merge(t, 1, Integer::sum);
                tf.put(d.id(), counts);
                counts.keySet().forEach(t -> df.merge(t, 1, Integer::sum));
            }
            avgLen = tf.values().stream().mapToInt(m -> m.values().stream().mapToInt(i -> i).sum()).average().orElse(1);
        }

        double idf(String term) {
            int n = tf.size(), f = df.getOrDefault(term, 0);
            return Math.log(1 + (n - f + 0.5) / (f + 0.5));
        }

        double score(String query, String docId) {
            Map<String, Integer> counts = tf.get(docId);
            int len = counts.values().stream().mapToInt(i -> i).sum();
            double s = 0;
            for (String term : tokens(query)) {
                int f = counts.getOrDefault(term, 0);
                if (f == 0) continue;
                double norm = 1 - b + b * len / avgLen;
                s += idf(term) * f * (k1 + 1) / (f + k1 * norm);
            }
            return s;
        }
    }

    static double cosine(double[] a, double[] b) {
        double dot = 0, na = 0, nb = 0;
        for (int i = 0; i < a.length; i++) { dot += a[i] * b[i]; na += a[i] * a[i]; nb += b[i] * b[i]; }
        return dot / (Math.sqrt(na) * Math.sqrt(nb));
    }

    /** Ranks ids by descending score (ties by id), keeping only positive scores. */
    static List<String> rank(Map<String, Double> scores) {
        return scores.entrySet().stream().filter(e -> e.getValue() > 0)
                .sorted(Map.Entry.<String, Double>comparingByValue().reversed().thenComparing(Map.Entry.comparingByKey()))
                .map(Map.Entry::getKey).toList();
    }

    /** Reciprocal Rank Fusion: sum of 1 / (k + rank) over every list a document appears in. */
    static List<String> rrf(int k, List<List<String>> rankings) {
        Map<String, Double> fused = new HashMap<>();
        for (List<String> ranking : rankings) {
            for (int r = 0; r < ranking.size(); r++) fused.merge(ranking.get(r), 1.0 / (k + r + 1), Double::sum);
        }
        return rank(fused);
    }

    static String fmt(Map<String, Double> scores, List<String> ids) {
        return ids.stream().limit(3).map(id -> id + "=" + String.format("%.2f", scores.get(id))).collect(Collectors.joining(" "));
    }

    public static void main(String[] args) {
        Bm25 bm25 = new Bm25(DOCS, 1.2, 0.75);
        System.out.printf("idf(the)=%.2f idf(err_token_expired)=%.2f%n", bm25.idf("the"), bm25.idf("err_token_expired"));

        Map<String, double[]> queries = new LinkedHashMap<>();
        queries.put("ERR_TOKEN_EXPIRED from payment service", new double[] {0.5, 0.3, 0.0, 0.6});
        queries.put("I paid two times for one course", new double[] {0.95, 0.0, 0.0, 0.1});

        for (var q : queries.entrySet()) {
            Map<String, Double> sparse = new HashMap<>(), dense = new HashMap<>();
            for (Doc d : DOCS) {
                sparse.put(d.id(), bm25.score(q.getKey(), d.id()));
                dense.put(d.id(), cosine(q.getValue(), d.embedding()));
            }
            List<String> sparseRank = rank(sparse), denseRank = rank(dense);
            System.out.println(q.getKey());
            System.out.println("  bm25:   " + fmt(sparse, sparseRank));
            System.out.println("  cosine: " + fmt(dense, denseRank));
            System.out.println("  rrf:    " + rrf(60, List.of(sparseRank, denseRank)).stream().limit(3).toList());
        }
    }
}
```

Run `java HybridSearch.java`. Expected output:

```text
idf(the)=0.88 idf(err_token_expired)=1.39
ERR_TOKEN_EXPIRED from payment service
  bm25:   d1=4.68
  cosine: d1=0.92 d2=0.67 d5=0.63
  rrf:    [d1, d2, d5]
I paid two times for one course
  bm25:   d2=1.45 d5=1.28
  cosine: d5=1.00 d2=0.99 d4=0.41
  rrf:    [d2, d5, d4]
```

Read it like an interviewer. For the error code, BM25 finds only `d1`: the code is rare, and "payment" doesn't match "payments" in `d2` and `d4` because there is no stemming. For the paraphrase, BM25 matched only the stop words "for" (in `d2`) and "i" (in `d5`), while the embeddings found the meaning. RRF then **tied** `d2` and `d5` (first and second in opposite lists), and the tie was broken by id: a re-ranker should decide that.

## Practise it

**Practice:** Add a stop-word list ("the", "for", "i") to `tokens` and run again. Which BM25 results disappear, and does the fused ranking change? Then set `b` to 0 and explain `d1`'s new score.

## References
- [Apache Lucene: BM25Similarity](https://lucene.apache.org/core/10_3_0/core/org/apache/lucene/search/similarities/BM25Similarity.html)
- [Cormack, Clarke and Büttcher: Reciprocal Rank Fusion (SIGIR 2009)](https://plg.uwaterloo.ca/~gvcormac/cormacksigir09-rrf.pdf)
- [Spring AI: Retrieval augmented generation](https://docs.spring.io/spring-ai/reference/api/retrieval-augmented-generation.html)
- [LangChain4j: RAG](https://docs.langchain4j.dev/tutorials/rag)
