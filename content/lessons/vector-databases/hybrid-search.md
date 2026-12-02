**Baseline:** Python 3.10 or later, standard library only; the re-ranker snippet uses sentence-transformers 6.x. **Prerequisites:** the earlier lessons in this topic.

## What you will learn
- why vector search alone misses some queries, and keyword search alone misses others;
- how BM25 scores keywords, and how Reciprocal Rank Fusion (RRF) merges two ranked lists safely;
- where a cross-encoder re-ranker fits, and what it costs.

## Two kinds of retrieval
**Dense** retrieval (embeddings) matches meaning. It finds "connections keep dropping" for a query about "intermittent network failures". It is weak on exact tokens it has rarely seen: error codes, product names, version numbers and identifiers such as `ERR_CONN_RESET`.

**Sparse** retrieval (keywords) is the opposite. **BM25**, the default ranking in Lucene-based engines, scores a document higher when:
- a query term appears in it, with diminishing returns for repeats (the `k1` parameter, often 1.2);
- the term is rare across the collection (inverse document frequency, IDF);
- the document is short, so the match is a larger share of it (the `b` parameter, often 0.75).

BM25 has no idea that "dropping" and "disconnect" are related. It also depends on the analyser: without stemming, "connection" and "connections" are different terms.

**Hybrid search** runs both retrievers and merges the results.

## Fusing two ranked lists
The scores can't simply be added. BM25 scores are unbounded and depend on the collection, while cosine similarity lies between -1 and 1. A weighted sum of raw scores lets whichever scale is larger dominate. Normalising scores (min-max, for example) helps, but the weights then need tuning, and change as the data changes.

**Reciprocal Rank Fusion** ignores scores and uses only positions:

```text
RRF(d) = sum over each result list of 1 / (k + rank of d in that list)
```

Ranks start at 1, and `k = 60` is the value from the original paper (Cormack, Clarke and Büttcher, 2009). A document ranked well in both lists beats one ranked first in only one list. A document missing from a list gets nothing from it. RRF needs no tuning, which is why many search engines offer it built in.

## Re-ranking with a cross-encoder
An embedding model is a **bi-encoder**: it encodes the query and each document separately, which is fast and lets you index documents in advance. A **cross-encoder** reads the query and one document together, and outputs a relevance score. That is more accurate, because every query word can attend to every document word, but it costs one model call per pair and can't be pre-computed.

So use it only as a second stage: fuse, take the top 20 to 100 candidates, re-rank them, keep the best few for the LLM.

```python
from sentence_transformers import CrossEncoder

reranker = CrossEncoder("cross-encoder/ms-marco-MiniLM-L6-v2")
passages = [DOCS[d] for d in fused[:50]]
for hit in reranker.rank(query, passages)[:5]:      # sorted, best first
    print(round(float(hit["score"]), 2), passages[hit["corpus_id"]])
```

Measure each stage separately. Recall@k of the candidate list tells you whether the right chunk was found at all. A re-ranker can only reorder what retrieval found.

## Worked example
BM25 is implemented in full. The dense rankings are fixed lists standing in for a vector index, so the script runs without a model. Save as `hybrid.py` and run `python hybrid.py`.

```python
import math
import re
from collections import Counter

DOCS = {
    "d1": "Fix ERR_CONN_RESET when content-service calls PostgreSQL",
    "d2": "Connections dropping between services: timeouts, retries and keep-alive",
    "d3": "Kubernetes liveness probes restart progress-service",
    "d4": "Reset your password on the learning site",
    "d5": "Tune the PostgreSQL connection pool size",
}
# Stand-in for a vector index: rankings an embedding model could return.
# They are fixed here so the example runs without a model.
DENSE = {
    "ERR_CONN_RESET from content-service": ["d4", "d2", "d1", "d5", "d3"],
    "why do my service connections keep dropping": ["d2", "d5", "d1", "d3", "d4"],
}


def tokens(text):
    return re.findall(r"[a-z0-9_]+", text.lower())


class BM25:
    def __init__(self, docs, k1=1.2, b=0.75):
        self.k1, self.b = k1, b
        self.tf = {d: Counter(tokens(t)) for d, t in docs.items()}
        self.len = {d: sum(c.values()) for d, c in self.tf.items()}
        self.avg = sum(self.len.values()) / len(docs)
        df = Counter(term for c in self.tf.values() for term in c)
        n = len(docs)
        self.idf = {t: math.log(1 + (n - f + 0.5) / (f + 0.5)) for t, f in df.items()}

    def score(self, query, doc):
        s = 0.0
        for term in tokens(query):
            f = self.tf[doc].get(term, 0)
            if f:
                norm = 1 - self.b + self.b * self.len[doc] / self.avg
                s += self.idf[term] * f * (self.k1 + 1) / (f + self.k1 * norm)
        return s

    def rank(self, query):
        scores = {d: self.score(query, d) for d in self.tf}
        return [d for d in sorted(scores, key=scores.get, reverse=True) if scores[d] > 0], scores


def rrf(*rankings, k=60):
    fused = Counter()
    for ranking in rankings:
        for rank, doc in enumerate(ranking, start=1):
            fused[doc] += 1 / (k + rank)
    return [d for d, _ in fused.most_common()]


bm25 = BM25(DOCS)
for query, dense in DENSE.items():
    keyword, scores = bm25.rank(query)
    print(query)
    print("  bm25: ", [(d, round(scores[d], 2)) for d in keyword])
    print("  dense:", dense[:3])
    print("  rrf:  ", rrf(keyword, dense)[:3])
```

Expected output:

```text
ERR_CONN_RESET from content-service
  bm25:  [('d1', 3.65), ('d3', 0.93)]
  dense: ['d4', 'd2', 'd1']
  rrf:   ['d1', 'd3', 'd4']
why do my service connections keep dropping
  bm25:  [('d2', 3.72), ('d3', 0.93), ('d1', 0.88)]
  dense: ['d2', 'd5', 'd1']
  rrf:   ['d2', 'd3', 'd1']
```

For the error code, the stand-in dense list puts the password-reset page first, as an embedding model can when a rare code looks like the word "reset". BM25 finds the exact token, so RRF ranks `d1` first. For the natural-language query both agree on `d2`. Note `d3`, which rises only because it shares the word "service". That is the kind of weak match a re-ranker demotes.

## Practice and self-review
1. Compute the RRF score of `d1` for the first query by hand, and check it beats `d3`.
2. `d5` ("connection pool") never appears in the BM25 list for the second query. Why? What analyser feature would fix it?
3. Replace RRF with a plain sum of raw BM25 and cosine scores. Describe a case where one retriever then always wins.
4. You re-rank the top 50 with a cross-encoder at 5 ms per pair. What does that add to each query's latency, and how could you reduce it?

## References
- [Cormack, Clarke and Büttcher: Reciprocal Rank Fusion (SIGIR 2009)](https://plg.uwaterloo.ca/~gvcormac/cormacksigir09-rrf.pdf)
- [Sentence Transformers: cross-encoder usage](https://sbert.net/docs/cross_encoder/usage/usage.html)
- [OpenSearch: hybrid search](https://docs.opensearch.org/latest/vector-search/ai-search/hybrid-search/index/)
