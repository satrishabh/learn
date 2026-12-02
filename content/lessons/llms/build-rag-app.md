**Baseline:** PostgreSQL with pgvector 0.8, Python 3.10 or later with psycopg 3, pgvector-python and sentence-transformers 6.x; the worked example uses only the standard library. **Prerequisites:** "Embeddings and RAG" and "Agents, tools and production" in this topic.

## What you will learn
You will build a RAG chatbot over the sarvaikam handbook in four steps: a schema, ingestion, retrieval with grounded generation, and an evaluation harness. The harness is the part that tells you whether a change made things better.

## Step 1: the schema
Store each chunk with what you need to cite, filter and re-embed it later.

```sql
CREATE EXTENSION IF NOT EXISTS vector;
CREATE TABLE chunks (
    id        bigserial PRIMARY KEY,
    source    text NOT NULL,            -- e.g. 'handbook/progress.md'
    chunk_id  text NOT NULL UNIQUE,     -- e.g. 'handbook/progress.md#2', used in citations
    body      text NOT NULL,
    model     text NOT NULL,            -- embedding model name: re-embed when it changes
    embedding vector(384) NOT NULL      -- all-MiniLM-L6-v2 outputs 384 dimensions
);
CREATE INDEX ON chunks USING hnsw (embedding vector_cosine_ops);
```

## Step 2: ingest and retrieve
```python
import psycopg
from pgvector import Vector
from pgvector.psycopg import register_vector
from sentence_transformers import SentenceTransformer

MODEL = "sentence-transformers/all-MiniLM-L6-v2"
embedder = SentenceTransformer(MODEL)
conn = psycopg.connect("dbname=sarvaikam", autocommit=True)
register_vector(conn)

def ingest(source, chunks):           # chunks: [{"id": ..., "text": ...}] from your chunker
    vectors = embedder.encode_document([c["text"] for c in chunks])
    with conn.transaction():          # replace a document's chunks atomically
        conn.execute("DELETE FROM chunks WHERE source = %s", (source,))
        for c, v in zip(chunks, vectors):
            conn.execute(
                "INSERT INTO chunks (source, chunk_id, body, model, embedding) "
                "VALUES (%s, %s, %s, %s, %s)", (source, c["id"], c["text"], MODEL, Vector(v)))

def retrieve(question, k=5):
    q = Vector(embedder.encode_query(question))
    return conn.execute(
        "SELECT chunk_id, body FROM chunks ORDER BY embedding <=> %s LIMIT %s", (q, k)).fetchall()
```

Re-ingesting a document deletes its old chunks first. Otherwise edited documents leave stale chunks behind, and the bot quotes the old policy.

## Step 3: generate with citations
Build the prompt with the template from "Embeddings and RAG", labelling each source with its `chunk_id`. With the Anthropic Python SDK, the call looks like this:

```python
import os
import anthropic

client = anthropic.Anthropic()                 # reads ANTHROPIC_API_KEY
message = client.messages.create(
    model=os.environ["LLM_MODEL"],             # a current model ID; names change, so configure it
    max_tokens=500,
    system=SYSTEM_PROMPT,
    messages=[{"role": "user", "content": user_prompt}],
)
answer = message.content[0].text
```

Before showing the answer, check that every cited id was one of the retrieved chunks: a citation to a chunk the model never saw is invented. Then show the cited sources as links.

## Step 4: evaluate before you tune
A golden set is a list of real questions, each with the evidence a good answer needs. Score retrieval first:
- **recall@k**: the share of questions whose evidence is in the top k chunks;
- **MRR** (mean reciprocal rank): the average of 1 / rank of the first good chunk, so rank 1 scores 1 and rank 2 scores 0.5;
- **context size**: the words (really tokens) sent per question, which you pay for on every call.

Then score answers: does each answer contain the required facts, cite real sources, and refuse when it should? Score with exact checks where you can, and an LLM judge with a written rubric where you can't. The LLMOps lesson turns this into a CI gate.

## Worked example
The harness compares chunking settings on a golden set. The retriever is a word-count stand-in, so the script runs with no dependencies. In the real app, call `retrieve()` instead. Save as `rag_eval.py` and run `python rag_eval.py`.

```python
import math
import re
from collections import Counter

DOCS = {
    "progress.md": "The progress-service stores finished lessons in PostgreSQL. "
                   "It publishes a LessonCompleted event after each commit. "
                   "Streaks reset at midnight in the learner's time zone. "
                   "A streak needs one finished lesson per day.",
    "certificates.md": "Certificates are issued when every lesson in a topic is finished. "
                       "The content-service signs each certificate as a PDF. "
                       "A revoked certificate stays listed but shows a warning.",
    "accounts.md": "Learners sign in with email links that expire after fifteen minutes. "
                   "Deleting an account removes progress after a thirty day grace period. "
                   "Admins can export a learner's data as JSON.",
}
# Golden set: a question and a phrase that a useful chunk must contain.
GOLDEN = [
    ("When do streaks reset?", "midnight in the learner's time zone"),
    ("Which event is published when a lesson is completed?", "LessonCompleted event"),
    ("Who signs certificates?", "content-service signs each certificate"),
    ("How long do sign-in links last?", "expire after fifteen minutes"),
    ("What happens to progress when I delete my account?", "thirty day grace period"),
    ("Can a revoked certificate still be seen?", "stays listed but shows a warning"),
]


def chunk(docs, max_words, overlap):
    out = []
    for name, text in docs.items():
        sentences, current = re.split(r"(?<=\.)\s+", text), []
        for s in sentences:
            if current and len(" ".join(current + [s]).split()) > max_words:
                out.append((name, " ".join(current)))
                current = current[-overlap:] if overlap else []
            current.append(s)
        out.append((name, " ".join(current)))
    return out


def embed(text):                       # stand-in retriever: swap in your embedding model
    return Counter(re.findall(r"[a-z]+", text.lower()))


def cosine(a, b):
    dot = sum(a[t] * b[t] for t in a)
    return dot / (math.sqrt(sum(v * v for v in a.values()) * sum(v * v for v in b.values())) or 1)


def evaluate(max_words, overlap, k=3):
    chunks = chunk(DOCS, max_words, overlap)
    hits_at_1 = hits_at_k = rr = words = 0
    misses = []
    for question, evidence in GOLDEN:
        q = embed(question)
        ranked = sorted(chunks, key=lambda c: cosine(q, embed(c[1])), reverse=True)
        ranks = [i for i, (_, text) in enumerate(ranked, 1) if evidence in text]
        first = ranks[0] if ranks else None
        words += sum(len(text.split()) for _, text in ranked[:k])
        if first != 1:
            misses.append(question)
        hits_at_1 += first == 1
        hits_at_k += first is not None and first <= k
        rr += 1 / first if first else 0
    n = len(GOLDEN)
    print(f"max_words={max_words:<3} overlap={overlap} chunks={len(chunks):<2} "
          f"recall@1={hits_at_1 / n:.2f} recall@{k}={hits_at_k / n:.2f} MRR={rr / n:.2f} context_words={words // n}")
    print("   not first:", misses)


for max_words, overlap in ((10, 0), (20, 1), (60, 0)):
    evaluate(max_words, overlap)
```

Expected output:

```text
max_words=10  overlap=0 chunks=10 recall@1=0.83 recall@3=1.00 MRR=0.92 context_words=26
   not first: ['Which event is published when a lesson is completed?']
max_words=20  overlap=1 chunks=8  recall@1=0.83 recall@3=1.00 MRR=0.89 context_words=52
   not first: ['Which event is published when a lesson is completed?']
max_words=60  overlap=0 chunks=3  recall@1=0.83 recall@3=1.00 MRR=0.92 context_words=90
   not first: ['Which event is published when a lesson is completed?']
```

Whole-document chunks (60 words) retrieve no better here, but send more than three times the context of the smallest chunks. The same question fails everywhere: "completed" doesn't match the token "LessonCompleted". No chunk size fixes that. An embedding model or hybrid search might, and the harness is how you would find out.

## Practice and self-review
1. Add two golden questions from your own documents, including one whose evidence spans two sentences. Which settings find it?
2. Replace `embed` and `cosine` with calls to your real `retrieve()`, and compare the numbers.
3. Write a check that fails when an answer cites a `chunk_id` that wasn't retrieved.
4. Add a question the documents can't answer. What should the retrieval metrics and the answer check each report?

## References
- [pgvector-python: Psycopg 3 usage](https://github.com/pgvector/pgvector-python)
- [Psycopg 3 documentation](https://www.psycopg.org/psycopg3/docs/)
- [Anthropic Python SDK](https://github.com/anthropics/anthropic-sdk-python)
