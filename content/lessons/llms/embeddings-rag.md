**Baseline:** Python 3.10 or later, standard library only. **Prerequisites:** "How LLMs work" and "Prompt engineering" in this topic. The Vector Databases topic covers embeddings and indexes in more depth.

## What you will learn
- why retrieval-augmented generation (RAG) exists, and when to use it instead of fine-tuning;
- the two halves of a RAG pipeline: ingestion and query time;
- how to chunk documents and build a grounded prompt with citations;
- why you evaluate retrieval separately from the answer.

## Why RAG
An LLM knows only its training data plus what is in the context window. It has never seen your internal handbook, so asked about it, it may answer fluently and wrongly.

**Retrieval-augmented generation** fixes this at query time: find the passages that answer the question, put them in the prompt, and tell the model to answer from them only. Answers can cite sources, and updating knowledge means updating documents, not retraining.

| Approach | Good for | Weak at |
|---|---|---|
| RAG | Facts that change, private documents, answers that need citations | Questions that need the whole corpus at once ("summarise all tickets") |
| Fine-tuning | Style, format, a narrow task done many times | Adding facts reliably; each update means another training run |
| A long context | A few documents that fit in the window | Large corpora: cost and latency grow with every token sent |

## The pipeline
**Ingestion** (offline, repeated when documents change):
1. Load and clean documents, keeping headings.
2. Split them into **chunks**.
3. Embed each chunk, and store the vector with its text and metadata: source, heading, last-updated date and access rights.

**Query time:**
1. Embed the question with the **same** embedding model.
2. Retrieve the top-k chunks, applying filters such as the user's permissions.
3. Build a prompt with the chunks, labelled by source id.
4. Generate, and return the answer with its citations.

## Chunking
A chunk is the unit you retrieve, so it should answer something on its own.
- **Too large**, and one chunk mixes several topics. Its embedding blurs, and you pay for irrelevant tokens in every prompt.
- **Too small**, and a chunk loses the context that makes it meaningful ("It writes to PostgreSQL": what does?).
- Split on structure first (headings, paragraphs), then pack whole sentences up to a size limit. Repeat the section heading in every chunk.
- A small **overlap** (a sentence or two) keeps a fact that crosses a boundary findable. The cost is near-duplicate chunks in the results; remove them before building the prompt.

## Grounding and evaluation
Tell the model to answer only from the sources, cite source ids, and say "I don't know" when the sources lack the answer. Wrap the sources in delimiters and treat them as data: a retrieved document can contain injected instructions.

A wrong answer has three possible causes, and each needs a different fix:
- **Retrieval missed.** The right chunk was not in the top k. Fix chunking, the embedding model, or add keyword search.
- **The model ignored or misread the context.** Fix the prompt or the model.
- **The answer is not in the documents.** The right behaviour is "I don't know".

So measure retrieval on its own (did the right chunk come back?) before judging answers. The project lesson builds that harness.

## Worked example
This chunker keeps headings and overlaps by one sentence. Word counts stand in for an embedding model, so the script runs with no dependencies. Save as `rag_basics.py` and run `python rag_basics.py`.

```python
import math
import re
from collections import Counter

HANDBOOK = """# Progress service
The progress-service stores which lessons a learner has finished.
It writes to PostgreSQL and publishes a LessonCompleted event.

# Streaks
A streak counts consecutive days with at least one finished lesson.
Streaks reset at midnight in the learner's time zone.
Travel does not break a streak if the learner updates their time zone first.

# Certificates
A certificate is issued when every lesson in a topic is finished."""


def chunk(text, source, max_words=30, overlap=1):
    """Split on headings, then pack whole sentences into chunks of at most
    max_words. The last `overlap` sentences repeat at the start of the next
    chunk, and every chunk starts with its heading so it stands alone."""
    chunks = []
    for section in re.split(r"^# ", text, flags=re.M)[1:]:
        heading, body = section.split("\n", 1)
        sentences = re.split(r"(?<=\.)\s+", body.strip())
        current = []
        for s in sentences:
            if current and len(" ".join(current + [s]).split()) > max_words:
                chunks.append(f"{heading}: " + " ".join(current))
                current = current[-overlap:] if overlap else []
            current.append(s)
        chunks.append(f"{heading}: " + " ".join(current))
    return [{"id": f"{source}#{i}", "text": c} for i, c in enumerate(chunks)]


def embed(text):                       # stand-in: word counts, not a real model
    return Counter(re.findall(r"[a-z]+", text.lower()))


def cosine(a, b):
    dot = sum(a[t] * b[t] for t in a)
    return dot / math.sqrt(sum(v * v for v in a.values()) * sum(v * v for v in b.values()))


chunks = chunk(HANDBOOK, "handbook.md")
for c in chunks:
    print(c["id"], "|", c["text"])

question = "When do streaks reset?"
q = embed(question)
top = sorted(chunks, key=lambda c: cosine(q, embed(c["text"])), reverse=True)[:2]
context = "\n".join(f"[{c['id']}] {c['text']}" for c in top)
print(f"""
Answer using only the sources below and cite source ids in square brackets.
If the sources do not contain the answer, say "I don't know".
<sources>
{context}
</sources>
Question: {question}""")
```

Expected output:

```text
handbook.md#0 | Progress service: The progress-service stores which lessons a learner has finished. It writes to PostgreSQL and publishes a LessonCompleted event.
handbook.md#1 | Streaks: A streak counts consecutive days with at least one finished lesson. Streaks reset at midnight in the learner's time zone.
handbook.md#2 | Streaks: Streaks reset at midnight in the learner's time zone. Travel does not break a streak if the learner updates their time zone first.
handbook.md#3 | Certificates: A certificate is issued when every lesson in a topic is finished.

Answer using only the sources below and cite source ids in square brackets.
If the sources do not contain the answer, say "I don't know".
<sources>
[handbook.md#1] Streaks: A streak counts consecutive days with at least one finished lesson. Streaks reset at midnight in the learner's time zone.
[handbook.md#2] Streaks: Streaks reset at midnight in the learner's time zone. Travel does not break a streak if the learner updates their time zone first.
</sources>
Question: When do streaks reset?
```

The Streaks section was too long for one chunk, so it split in two, and the overlap repeated the "midnight" sentence. Both halves were retrieved: the overlap kept the fact findable, but it also spent prompt space on a duplicate sentence.

## Practice and self-review
1. Set `overlap=0`. Which chunks change? Is the question still answerable from the top result?
2. Ask "How do I get a certificate?" Which chunks come back, and why is the word-count stand-in weaker than an embedding model here?
3. Remove the heading prefix from each chunk. Which chunk becomes hard to understand on its own?
4. Add a "last updated" field to each chunk, and explain how you would use it when two chunks disagree.

## References
- [Sentence Transformers: semantic search](https://sbert.net/examples/sentence_transformer/applications/semantic-search/README.html)
- [pgvector documentation](https://github.com/pgvector/pgvector)
- [OWASP Top 10 for LLM applications](https://owasp.org/www-project-top-10-for-large-language-model-applications/)
