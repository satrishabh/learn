## Choose a vector store

- **pgvector**: vectors inside PostgreSQL. Simplest if you already run Postgres; joins with relational data
- **Dedicated**: Pinecone, Weaviate, Qdrant, Milvus. Scale to billions, built-in hybrid search and filtering
- **Search engines**: Elasticsearch / OpenSearch with kNN
- **Platform-native**: Snowflake Cortex Search, Databricks Vector Search, Azure AI Search, Vertex AI Vector Search

## What to compare

Key features to compare: metadata filtering, hybrid (keyword + vector) search, multi-tenancy, managed vs self-hosted, and cost per million vectors.