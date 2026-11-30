## Retrieval-augmented generation

**Retrieval-Augmented Generation** grounds answers in your data:

## How the pipeline works

1. Split documents into chunks
2. Embed the chunks and store them in a vector DB (pgvector, Pinecone, Cortex Search)
3. Embed the question and retrieve the top-k chunks
4. Put them in the prompt and generate

Evaluate retrieval quality separately from answer quality.