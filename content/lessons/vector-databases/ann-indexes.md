**Baseline:** Python 3.10 or later, standard library only; pgvector 0.8 parameter names. **Prerequisites:** "Embeddings and similarity" in this topic.

## What you will learn
- why exact nearest-neighbour search stops scaling;
- how the two most used approximate indexes, IVF and HNSW, avoid most of the work;
- how to measure the price you pay, using **recall@k**, and which knobs trade recall for speed.

## Why exact search stops scaling
Exact (brute-force) search compares the query with every stored vector. With 10 million vectors of 768 dimensions, that is 7.68 billion multiply-adds per query. It is perfectly accurate, and fine for a few hundred thousand vectors, but too slow and costly for large collections under load.

An **approximate nearest neighbour (ANN)** index looks at only a small part of the data. It usually returns the true nearest neighbours, but not always. That trade is acceptable because embeddings are themselves approximate: the 11th-closest chunk is often as useful as the 10th.

## The main index families
| Index | Idea | Main knobs (pgvector name) | Trade-offs |
|---|---|---|---|
| **IVF** (inverted file) | k-means splits vectors into lists; a query scans only the lists nearest to it | `lists` at build time, `ivfflat.probes` at query time | Fast to build, low memory. Needs data before you build it, and recall drops as the data drifts from the original clusters |
| **HNSW** (hierarchical navigable small world) | A layered graph; search starts at a sparse top layer and greedily walks towards the query | `m` and `ef_construction` at build time, `hnsw.ef_search` at query time | Best recall for the speed. Slower to build and uses more memory for the graph links |
| **PQ** and other quantisation | Store compressed codes instead of full float vectors | code size, number of sub-vectors | Much less memory, lower accuracy. Often combined with IVF and followed by re-scoring the top hits at full precision |

In pgvector the defaults are `m = 16`, `ef_construction = 64`, `hnsw.ef_search = 40` and `ivfflat.probes = 1`. FAISS uses the names `nlist`, `nprobe`, `M` and `efSearch` for the same ideas.

## Measuring and tuning
**recall@k** is the share of the true top-k neighbours that the index returned. Measure it on a sample of real queries: run exact search to get the ground truth, run the index, and compare. Then raise the query-time knob (`probes` or `ef_search`) until recall meets your target, and check latency at that setting.

Traps people hit:
- **Filters cut results.** In pgvector, a `WHERE` clause is applied after the approximate scan. With `ef_search = 40` and a filter matching 10% of rows, you get about 4 rows back, not 10. pgvector 0.8 added iterative index scans (`SET hnsw.iterative_scan = strict_order;`) to keep scanning until enough rows pass.
- **Building IVF on an empty table.** The lists are learned from the rows present at build time. Load representative data first, and rebuild after large changes.
- **Tuning on synthetic data.** Recall depends on your data's shape. Tune with real embeddings and real queries.
- **Forgetting memory.** HNSW performs best when the graph fits in RAM.

## Worked example
This builds a tiny IVF index in pure Python and compares it with exact search. Save as `ivf.py` and run `python ivf.py`. It takes a few seconds.

```python
import random

random.seed(7)
DIM, N, NLIST, K = 16, 3000, 30, 10


def dist2(a, b):                       # squared Euclidean distance
    return sum((x - y) ** 2 for x, y in zip(a, b))


# Synthetic data: 3,000 vectors around 40 random centres, plus 50 queries.
centres = [[random.gauss(0, 1) for _ in range(DIM)] for _ in range(40)]
def sample():
    c = random.choice(centres)
    return [x + random.gauss(0, 0.6) for x in c]
data = [sample() for _ in range(N)]
queries = [sample() for _ in range(50)]

# Build an IVF index: k-means splits the vectors into NLIST lists.
lists_centroids = random.sample(data, NLIST)
for _ in range(8):                     # a few rounds of k-means
    buckets = [[] for _ in range(NLIST)]
    for i, v in enumerate(data):
        buckets[min(range(NLIST), key=lambda c: dist2(v, lists_centroids[c]))].append(i)
    lists_centroids = [
        [sum(data[i][d] for i in b) / len(b) for d in range(DIM)] if b else lists_centroids[c]
        for c, b in enumerate(buckets)
    ]
inverted_lists = buckets


def exact(q):
    return sorted(range(N), key=lambda i: dist2(q, data[i]))[:K], N


def ivf_search(q, nprobe):
    nearest = sorted(range(NLIST), key=lambda c: dist2(q, lists_centroids[c]))[:nprobe]
    candidates = [i for c in nearest for i in inverted_lists[c]]
    best = sorted(candidates, key=lambda i: dist2(q, data[i]))[:K]
    return best, NLIST + len(candidates)   # distances computed


truth = [exact(q)[0] for q in queries]
print(f"exact search: recall@{K}=1.000, distances per query={N}")
for nprobe in (1, 2, 4, 8):
    hits = comps = 0
    for q, t in zip(queries, truth):
        found, cost = ivf_search(q, nprobe)
        hits += len(set(found) & set(t))
        comps += cost
    print(f"nprobe={nprobe}: recall@{K}={hits / (K * len(queries)):.3f}, "
          f"distances per query={comps // len(queries)}")
```

Expected output:

```text
exact search: recall@10=1.000, distances per query=3000
nprobe=1: recall@10=0.976, distances per query=154
nprobe=2: recall@10=0.986, distances per query=271
nprobe=4: recall@10=1.000, distances per query=491
nprobe=8: recall@10=1.000, distances per query=932
```

With one list probed, the index does about 5% of the work and still finds 97.6% of the true neighbours. The misses are neighbours that sit in a different list, just over a cluster boundary. Probing more lists fixes that, at a cost that grows with `nprobe`.

## Practice and self-review
1. Raise the noise in `sample()` from 0.6 to 1.2, so the clusters overlap. What happens to recall at `nprobe=1`, and why?
2. Change `NLIST` to 100. How do recall and work per query change at each `nprobe`?
3. Your HNSW index returns 4 rows for a query with `LIMIT 10` and a tenant filter. Explain why, and give two fixes.
4. Why must you measure recall against exact search, rather than eyeballing a few results?

## References
- [pgvector: HNSW, IVFFlat and filtering](https://github.com/pgvector/pgvector)
- [FAISS: guidelines to choose an index](https://github.com/facebookresearch/faiss/wiki/Guidelines-to-choose-an-index)
- [Malkov and Yashunin: the HNSW paper](https://arxiv.org/abs/1603.09320)
