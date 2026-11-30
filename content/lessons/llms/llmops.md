## Run LLMs in production

**Evaluate continuously**

- Build a golden dataset of inputs with expected properties
- Score with exact checks, embeddings similarity or an LLM-as-judge rubric
- Run evals in CI whenever prompts or models change

## Serve open models

**Serve open models**

```bash
# local
ollama run llama3.1
# production GPU serving with an OpenAI-compatible API
vllm serve meta-llama/Llama-3.1-8B-Instruct --max-model-len 8192
```

**Control cost and latency**

- Route easy requests to small models
- Cache responses and use prompt caching for long system prompts
- Stream tokens to users
- Track tokens, latency and cost per feature

**Observe**: trace every call (Langfuse, OpenTelemetry), log prompts and outputs with PII redaction, and collect user feedback.