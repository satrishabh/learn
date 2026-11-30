## Combine keywords and vectors

Vectors miss exact terms (error codes, product names); keywords miss synonyms. Combine both.

## Rank fusion

**Reciprocal Rank Fusion (RRF)** merges ranked lists:

```python
def rrf(*rankings, k=60):
    scores = {}
    for ranking in rankings:
        for rank, doc in enumerate(ranking):
            scores[doc] = scores.get(doc, 0) + 1 / (k + rank + 1)
    return sorted(scores, key=scores.get, reverse=True)

results = rrf(bm25_results, vector_results)
```

Then apply a **cross-encoder re-ranker** (e.g. `cross-encoder/ms-marco-MiniLM-L-6-v2`) to the top 50 for the best precision.