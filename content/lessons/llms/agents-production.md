**Baseline:** Python 3.10 or later, standard library only. **Prerequisites:** "Prompt engineering" and "Embeddings and RAG" in this topic.

## What you will learn
What an agent is, how agents fail, and the controls to add before one runs in production.

## From one call to an agent
An **agent** lets an LLM call **tools** in a loop: APIs, SQL queries, search, code execution. Each turn, the model either asks for a tool with arguments or gives a final answer. Your code runs the tool and adds the result to the context, and the model picks the next step. The advanced lesson "Tool calling, agents and MCP" covers tool schemas and MCP.

The risk: the model chooses the path, so it can take twenty steps, call the wrong tool, or loop.

## Production controls
- **Guardrails and output validation**: allow only listed tools, validate every argument and the final answer, and require human approval for actions that change data or spend money.
- **Cost and latency**: cap steps and tokens per request, cache repeated results, and route simple steps to smaller models.
- **Observability**: trace prompts, responses, tool calls, tokens and latency for every step.
- **Evaluation sets that run in CI**: tasks with expected outcomes (right tool, correct answer, few steps), run on every prompt, model or tool change so quality does not quietly regress.

## Where the model runs
Managed APIs are quickest to start and offer the largest models. Open-weight models run locally with Ollama or on your GPUs with vLLM, which helps when data must stay in your network or volume makes per-token pricing expensive.

## Worked example
```python
import json

TOOLS = {"get_progress": lambda topic: {"topic": topic, "percent": 40}}
MAX_STEPS = 5

def fake_model(messages):           # stands in for a real LLM API call
    if messages[-1]["role"] == "user":
        return {"tool": "get_progress", "args": {"topic": "llms"}}
    return {"answer": "You are 40% through the LLMs topic."}

def run_agent(question):
    messages = [{"role": "user", "content": question}]
    for step in range(MAX_STEPS):
        reply = fake_model(messages)
        print("trace", step, json.dumps(reply))   # send to your tracing tool
        if "answer" in reply:
            return reply["answer"]
        name, args = reply.get("tool"), reply.get("args", {})
        if name not in TOOLS or set(args) != {"topic"}:
            result = {"error": "unknown tool or bad arguments"}
        else:
            result = TOOLS[name](**args)
        messages.append({"role": "tool", "content": json.dumps(result)})
    return "Stopped: step limit reached."

print(run_agent("How far am I in the LLMs topic?"))
```

Expected output:

```text
trace 0 {"tool": "get_progress", "args": {"topic": "llms"}}
trace 1 {"answer": "You are 40% through the LLMs topic."}
You are 40% through the LLMs topic.
```

You should see two trace lines, the tool call then the answer, followed by `You are 40% through the LLMs topic.`

## Practice and self-review
1. Make `fake_model` always ask for a tool. Confirm the run stops at the step limit.
2. Send `{"topic": "llms", "limit": 5}`. Why is returning an error to the model better than raising?
3. Write three evaluation cases as JSON: question, expected tool, expected answer text.

## References
- [vLLM documentation](https://docs.vllm.ai/)
- [OpenTelemetry documentation](https://opentelemetry.io/docs/)
- [OWASP Top 10 for LLM applications](https://owasp.org/www-project-top-10-for-large-language-model-applications/)
