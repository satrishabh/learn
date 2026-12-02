**Baseline:** Python 3.10 or later; the worked example uses only the standard library. Model snippets use sentence-transformers 6.x. **Prerequisites:** basic Python, and what a vector (a list of numbers) is.

## What you will learn
- what an embedding is and where it comes from;
- the three common similarity measures: cosine, dot product and Euclidean distance;
- why normalising vectors matters, and the traps that make search results quietly wrong.

## From meaning to numbers
An **embedding model** maps a piece of text (or an image, or audio) to a fixed-length vector, such as 384 or 1,024 numbers. The model is trained so that inputs with similar meaning land close together. "Deploy a container" and "run a Docker image" share almost no words, yet their vectors are close. "Bake a cake" lands far away.

That is what makes **semantic search** work. Embed every document once and store the vectors. At search time, embed the query and return the nearest vectors. Keyword search can't do this, because it only matches words that appear in the text.

```python
from sentence_transformers import SentenceTransformer

model = SentenceTransformer("sentence-transformers/all-MiniLM-L6-v2")   # 384 dimensions
docs = model.encode_document(["run a docker image", "bake a cake"])
query = model.encode_query("deploy a container")
print(model.similarity(query, docs))       # a 1 x 2 tensor of cosine scores
```

The first score is the higher one. The individual dimensions have no human meaning. Only distances between vectors from the **same model** mean anything.

## Measuring similarity
| Measure | Formula | Range | Notes |
|---|---|---|---|
| Cosine similarity | a·b / (‖a‖ ‖b‖) | -1 to 1 | Compares direction only, so length doesn't matter |
| Dot product | a·b | any number | Rewards long vectors as well as direction |
| Euclidean (L2) distance | ‖a − b‖ | 0 upwards | Smaller means closer |

If every vector has length 1 (it is **normalised**), all three give the same ranking. Cosine similarity then equals the dot product, which is cheaper to compute. Many models can output normalised vectors, and most stores ask you to choose one metric per index. Use the metric the model card recommends.

## Traps
- **Mixing models.** A vector from one model means nothing next to a vector from another, or even from a new version of the same model. Changing the model means re-embedding everything, so store the model name and version with each vector.
- **Dot product on unnormalised vectors.** A long vector can beat a better match on direction. Normalise first, or use cosine.
- **Truncation.** Each model has a maximum input length, and longer text is cut off silently. The end of a long document never reaches the vector. This is one reason to split documents into chunks.
- **Query and document prompts.** Some models expect different prefixes for queries and documents. `encode_query` and `encode_document` apply the model's own prompts, if it defines any.
- **Similar isn't relevant.** "How do I delete my account?" and "How do I create my account?" are close in meaning, but need different answers.

## Worked example
The vectors below are hand-made, with four labelled dimensions, so you can see why each score comes out as it does. Save as `similarity.py` and run `python similarity.py`.

```python
import math

# Toy 4-dimensional embeddings with hand-labelled dimensions:
#   [containers, deployment, cooking, databases]
# A real model learns hundreds of unlabelled dimensions from data.
DOCS = {
    "Run a Docker image":               [0.9, 0.7, 0.0, 0.1],
    "Deploy a container to Kubernetes": [0.8, 0.9, 0.0, 0.2],
    "Bake a sourdough loaf":            [0.0, 0.0, 1.0, 0.0],
    "Back up a PostgreSQL database":    [0.1, 0.3, 0.0, 0.9],
}
QUERY = [0.7, 0.7, 0.0, 0.1]          # "ship my app in a container"


def dot(a, b):
    return sum(x * y for x, y in zip(a, b))


def norm(a):
    return math.sqrt(dot(a, a))


def cosine(a, b):
    return dot(a, b) / (norm(a) * norm(b))


def euclidean(a, b):
    return math.sqrt(sum((x - y) ** 2 for x, y in zip(a, b)))


def normalise(a):
    n = norm(a)
    return [x / n for x in a]


def top(metric, docs, best_is_high=True):
    scored = sorted(((metric(QUERY, v), t) for t, v in docs.items()), reverse=best_is_high)
    return [f"{t} ({s:.3f})" for s, t in scored[:2]]


print("cosine:   ", top(cosine, DOCS))
print("dot:      ", top(dot, DOCS))
print("euclidean:", top(euclidean, DOCS, best_is_high=False))

# Trap: an unnormalised vector with a large magnitude wins on dot product.
skewed = dict(DOCS)
skewed["Back up a PostgreSQL database"] = [3 * x for x in DOCS["Back up a PostgreSQL database"]]
print("dot, one long vector:   ", top(dot, skewed))
print("cosine, one long vector:", top(cosine, skewed))

unit = {t: normalise(v) for t, v in skewed.items()}
print("dot after normalising:  ", top(dot, unit))
```

Expected output:

```text
cosine:    ['Deploy a container to Kubernetes (0.996)', 'Run a Docker image (0.992)']
dot:       ['Deploy a container to Kubernetes (1.210)', 'Run a Docker image (1.130)']
euclidean: ['Run a Docker image (0.200)', 'Deploy a container to Kubernetes (0.245)']
dot, one long vector:    ['Deploy a container to Kubernetes (1.210)', 'Run a Docker image (1.130)']
cosine, one long vector: ['Deploy a container to Kubernetes (0.996)', 'Run a Docker image (0.992)']
dot after normalising:   ['Deploy a container to Kubernetes (0.991)', 'Run a Docker image (0.987)']
```

Euclidean distance puts "Run a Docker image" first. These vectors are not normalised, and the Kubernetes vector is longer, so it sits further from the query point. The tripled database vector scores 1.11 on dot product: close to the top, but its direction is too different to win. The first practice task changes that.

## Practice and self-review
1. Change the multiplier from 3 to 6. Which document now wins on dot product? Why does cosine not change?
2. Normalise all four vectors before the first three `print` calls. Do the three metrics now agree on the order?
3. Add "Push an image to a container registry" with your own vector. Predict its rank before you run the script.
4. Your team upgrades the embedding model but only re-embeds new documents. What goes wrong, and how would you detect it?

## References
- [Sentence Transformers quickstart](https://sbert.net/docs/quickstart.html)
- [all-MiniLM-L6-v2 model card](https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2)
- [pgvector: vector types and distance operators](https://github.com/pgvector/pgvector)
