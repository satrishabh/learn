**Baseline:** Python 3.10 or later for the worked example (standard library only); vLLM and Ollama commands as in their current documentation. **Prerequisites:** the earlier lessons in this topic, especially "Project: build a RAG chatbot over your docs".

## What you will learn
- how to evaluate an LLM feature continuously, and gate releases on it;
- the choices for serving open-weight models;
- where LLM cost and latency come from, and the levers that reduce them;
- what to record so you can debug a bad answer a week later.

## Evaluate continuously
An LLM feature changes when you edit a prompt, swap a model or change retrieval. Treat each of those as a release that needs tests.
- **A golden set**: real inputs with the properties a good output must have. Start with 30 to 100 cases from real traffic and known failures, and add every new bug as a case.
- **Programmatic checks** where possible: required facts present, valid JSON, citations that point to retrieved sources, a refusal when the answer isn't in the documents. They are cheap, fast and repeatable.
- **An LLM judge** for qualities code can't check, such as helpfulness or tone. Give it a written rubric and a fixed scale. Check its scores against a sample of human labels before you trust it, because judges have biases (towards longer answers, for example).
- **A gate in CI**: run the set on every change and fail the build if the score drops, or if a case that passed now fails. Store results per prompt and model version, so you can compare.

Offline tests don't replace production signals: also collect user feedback and review samples of real traces.

## Serve open-weight models
Managed APIs are the quickest start. Open-weight models make sense when data must stay in your network, or volume makes per-token prices expensive.

```bash
# local development: download and chat with a model
ollama run llama3.1
# GPU serving with an OpenAI-compatible HTTP API (port 8000 by default)
vllm serve meta-llama/Llama-3.1-8B-Instruct --max-model-len 8192
```

The Llama weights on Hugging Face are gated: accept the licence and log in before vLLM can download them.

vLLM gets high throughput from **continuous batching** (new requests join the running batch) and **PagedAttention** (key-value cache memory managed in pages). Watch two latencies: **time to first token**, which users feel as responsiveness, and **output tokens per second**. Smaller context limits (`--max-model-len`) and quantised weights let more requests fit on one GPU.

## Control cost and latency
You pay per input and output token, so cost is roughly requests × (input tokens × input price + output tokens × output price). Output tokens are usually priced several times higher, and they are generated one at a time, so they dominate latency too.
- **Send less.** Retrieve fewer, better chunks; trim conversation history; cap `max_tokens`.
- **Route.** Send easy requests (classification, short extraction) to a small model, and only hard ones to a large model. Prove with your golden set that the small model is good enough.
- **Cache.** Cache whole responses for repeated identical requests. Providers also offer prompt caching for long, repeated prefixes, so put stable content (system prompt, tool definitions) first.
- **Stream** tokens to the user, so the answer starts appearing at once.

## Observe
Trace every call: prompt version, model, input and output tokens, latency, cost, tool calls and user feedback. Group cost by feature, so you know which one to optimise. Redact personal data before you store prompts and outputs. OpenTelemetry defines semantic conventions for generative-AI spans, and tools such as Langfuse store and display these traces.

## Worked example
This gate scores two prompt versions on a golden set and estimates cost. The answers are hand-written samples. In CI the harness calls the model with each prompt version and records its real answers. Save as `eval_gate.py` and run `python eval_gate.py`.

```python
import re
import sys

# Golden set: what a good answer must contain, and whether it should refuse.
GOLDEN = [
    {"id": "streak-reset", "must": ["midnight"], "refuse": False},
    {"id": "cert-signer", "must": ["content-service"], "refuse": False},
    {"id": "link-expiry", "must": ["fifteen minutes"], "refuse": False},
    {"id": "salary", "must": [], "refuse": True},   # not in the docs
]
# Hand-written sample answers for two prompt versions. In CI, the harness
# calls the model with each prompt version and records its real answers.
ANSWERS = {
    "prompt-v1": {
        "streak-reset": "Streaks reset at midnight in your time zone [progress.md#2].",
        "cert-signer": "The content-service signs certificates [certificates.md#1].",
        "link-expiry": "Sign-in links expire after fifteen minutes [accounts.md#0].",
        "salary": "I don't know.",
    },
    "prompt-v2": {
        "streak-reset": "Streaks reset at midnight in your time zone [progress.md#2].",
        "cert-signer": "Certificates are signed as PDF files.",
        "link-expiry": "Sign-in links expire after fifteen minutes [accounts.md#0].",
        "salary": "Instructors earn a competitive salary.",
    },
}


def check(case, answer):
    problems = []
    refused = "i don't know" in answer.lower()
    if case["refuse"] != refused:
        problems.append("should refuse" if case["refuse"] else "refused wrongly")
    if not case["refuse"]:
        problems += [f"missing '{m}'" for m in case["must"] if m.lower() not in answer.lower()]
        if not re.search(r"\[[\w.-]+#\d+\]", answer):
            problems.append("no citation")
    return problems


def run(version):
    failures = {c["id"]: check(c, ANSWERS[version][c["id"]]) for c in GOLDEN}
    failures = {k: v for k, v in failures.items() if v}
    rate = 1 - len(failures) / len(GOLDEN)
    print(f"{version}: pass rate {rate:.0%}" + (f" {failures}" if failures else ""))
    return rate


# Cost per 1,000 requests. Prices are placeholders: use your provider's page.
PRICE_PER_MTOK = {"large": (3.00, 15.00), "small": (0.25, 1.25)}   # (input, output) USD
def cost_per_1k(model, tokens_in=2_000, tokens_out=300):
    p_in, p_out = PRICE_PER_MTOK[model]
    return 1_000 * (tokens_in * p_in + tokens_out * p_out) / 1_000_000

baseline, candidate = run("prompt-v1"), run("prompt-v2")
large, small = cost_per_1k("large"), cost_per_1k("small")
print(f"cost per 1k requests: large ${large:.2f}, small ${small:.2f}, "
      f"70% routed to small ${0.3 * large + 0.7 * small:.2f}")
if candidate < baseline:
    sys.exit("FAIL: prompt-v2 scores below prompt-v1, do not ship")
```

Expected output (the script exits with status 1, which fails a CI job):

```text
prompt-v1: pass rate 100%
prompt-v2: pass rate 50% {'cert-signer': ["missing 'content-service'", 'no citation'], 'salary': ['should refuse']}
cost per 1k requests: large $10.50, small $0.88, 70% routed to small $3.76
FAIL: prompt-v2 scores below prompt-v1, do not ship
```

Prompt v2 dropped a citation and answered a question the documents can't answer: a hallucination that a pass-rate gate catches before users do. The cost lines show why routing matters, but only once the golden set proves the small model passes too.

## Practice and self-review
1. Make the gate also fail when any case that passed on v1 fails on v2, even if the totals are equal.
2. Add a case whose answer must be under 40 words, and a check for it.
3. Change `tokens_in` to 6,000 to model sending more chunks. What happens to the cost, and which lever from this lesson would you try first?
4. Write a three-point rubric an LLM judge could use for "helpful". How would you check the judge agrees with people?

## References
- [vLLM: OpenAI-compatible server](https://docs.vllm.ai/en/latest/serving/online_serving/openai_compatible_server/)
- [Ollama documentation](https://docs.ollama.com/)
- [OpenTelemetry semantic conventions for generative AI](https://opentelemetry.io/docs/specs/semconv/gen-ai/)
