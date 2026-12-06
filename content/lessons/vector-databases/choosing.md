**Baseline:** pgvector 0.8 on PostgreSQL; Python 3.10 or later for the sizing script. **Prerequisites:** "Embeddings and similarity" and "Approximate nearest neighbour indexes" in this topic.

## What you will learn
- the four kinds of vector store and what each is good at;
- the questions that actually decide the choice;
- how to estimate memory before you commit, so the choice survives contact with real data volumes.

## The four kinds of store
| Kind | Examples | Pick it when |
|---|---|---|
| A vector extension in your database | pgvector for PostgreSQL | You already run Postgres, want vectors next to relational data, and need transactions and joins |
| A dedicated vector database | Qdrant, Weaviate, Milvus, Pinecone | Vector search is the core workload, at large scale, with rich filtering and multi-tenancy built in |
| A search engine with vector fields | OpenSearch, Elasticsearch | You already run one for keyword search and want hybrid search in one place |
| A platform-native service | Azure AI Search, Vertex AI Vector Search, Databricks Vector Search, Snowflake Cortex Search | Your data and governance already live on that platform |

There is no best store. For the sarvaikam content-service, lessons already live in PostgreSQL, so pgvector is the obvious first try: one backup, one access-control model, and a `JOIN` from a chunk back to its lesson.

## The questions that decide
1. **How many vectors, how many dimensions, how fast must it grow?** This sets the memory bill (see the worked example).
2. **What must you filter on?** Tenant, language, permissions, date. Check how the store combines filters with the ANN index. A filter applied after the index scan can return too few rows. Stores with filter-aware indexes, or pgvector's iterative scans, avoid that.
3. **Do you need keyword search too?** Error codes and product names need it. A store with built-in hybrid search saves you running two systems. The "Hybrid search and re-ranking" lesson covers this.
4. **How fresh must results be?** Some stores make new writes searchable only after a short delay or a background merge. Check whether an insert is visible to the next query.
5. **Who runs it?** Self-hosting means upgrades, backups, monitoring and on-call. A managed service costs money but not your weekends.
6. **Can you leave?** Keep the source text and the embedding model name, so you can re-embed and move. Vectors without their source are a lock-in.

## pgvector limits worth knowing
- The `vector` type stores up to 16,000 dimensions, but HNSW and IVFFlat indexes accept at most 2,000.
- `halfvec` (16-bit floats) can be indexed up to 4,000 dimensions at half the memory. A 3,072-dimension model therefore needs `halfvec`, binary quantization or a smaller output size, if the model supports one.
- **Binary quantization** keeps one bit per dimension and can be indexed up to 64,000 dimensions: an expression index such as `USING hnsw ((binary_quantize(embedding)::bit(3072)) bit_hamming_ops)`. Hamming distance (`<~>`) on bits is coarse, so take more candidates than you need (say 20) by bits, then re-rank them by `embedding <=> query` on the full vectors.
- Distances are operators: `<->` (L2), `<=>` (cosine distance) and `<#>` (**negative** inner product, because Postgres index scans only sort ascending).

```sql
CREATE TABLE lesson_chunks (
    id         bigserial PRIMARY KEY,
    lesson_id  bigint NOT NULL REFERENCES lessons(id),
    body       text NOT NULL,
    embedding  halfvec(3072) NOT NULL
);
CREATE INDEX ON lesson_chunks USING hnsw (embedding halfvec_cosine_ops);
```

## Worked example
Before choosing, estimate memory. Raw vectors cost dimensions × bytes per dimension. HNSW adds neighbour links on top. Save as `sizing.py` and run `python sizing.py`.

```python
# Rough memory sizing for a vector index, before you pick a store.
BYTES_PER_DIM = {"float32 (vector)": 4, "float16 (halfvec)": 2, "1-bit (bit)": 1 / 8}


def raw_gib(n, dims, bytes_per_dim):
    return n * dims * bytes_per_dim / 2**30


def hnsw_links_gib(n, m):
    # Layer 0 keeps up to 2*m neighbour ids per vector, at least 4 bytes each
    # (pgvector stores 6-byte tuple ids); upper layers add a little more,
    # so treat this as a lower bound.
    return n * 2 * m * 4 / 2**30


for n, dims in ((1_000_000, 384), (1_000_000, 1536), (50_000_000, 768)):
    print(f"{n:>11,} vectors x {dims} dims")
    for label, b in BYTES_PER_DIM.items():
        print(f"    {label:<18} raw {raw_gib(n, dims, b):8.2f} GiB")
    print(f"    {'HNSW links, m=16':<18}     {hnsw_links_gib(n, 16):8.2f} GiB (extra)")
```

Expected output:

```text
  1,000,000 vectors x 384 dims
    float32 (vector)   raw     1.43 GiB
    float16 (halfvec)  raw     0.72 GiB
    1-bit (bit)        raw     0.04 GiB
    HNSW links, m=16           0.12 GiB (extra)
  1,000,000 vectors x 1536 dims
    float32 (vector)   raw     5.72 GiB
    float16 (halfvec)  raw     2.86 GiB
    1-bit (bit)        raw     0.18 GiB
    HNSW links, m=16           0.12 GiB (extra)
 50,000,000 vectors x 768 dims
    float32 (vector)   raw   143.05 GiB
    float16 (halfvec)  raw    71.53 GiB
    1-bit (bit)        raw     4.47 GiB
    HNSW links, m=16           5.96 GiB (extra)
```

A million small vectors fit easily on one Postgres server. Fifty million 768-dimension vectors at full precision need well over 100 GiB of RAM for a fast HNSW index. At that size, compression or a store built to shard data across machines starts to pay off. Binary (1-bit) vectors are tiny but lose accuracy, so they are usually used for a first pass, with the top hits re-scored at full precision. These are estimates: real stores add per-row overhead, so measure with your own data before you decide.

## Practice and self-review
1. Estimate memory for your own case: the number of documents, chunks per document and your model's dimensions.
2. A 3,072-dimension model, pgvector and an HNSW index: what fails with `vector(3072)`, and what are two fixes?
3. List three filters your product needs. For one candidate store, find in its documentation how filtering interacts with the ANN index.
4. Write down what you would need to move to another store in a year, and where each item lives today.

## References
- [pgvector documentation](https://github.com/pgvector/pgvector)
- [Qdrant documentation](https://qdrant.tech/documentation/)
- [OpenSearch vector search](https://docs.opensearch.org/latest/vector-search/)
