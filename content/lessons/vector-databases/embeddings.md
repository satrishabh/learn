## What embeddings are

An **embedding** maps text, images or audio to a vector where similar meanings are close together.

```python
from sentence_transformers import SentenceTransformer, util

m = SentenceTransformer('all-MiniLM-L6-v2')
a, b, c = m.encode(['deploy a container', 'run a docker image', 'bake a cake'])
print(util.cos_sim(a, b), util.cos_sim(a, c))   # high vs low
```

## Distance metrics

Distance metrics: **cosine** (most common for text), dot product, Euclidean. Normalize vectors to make cosine and dot product equivalent.