**Baseline:** Model lists read from each provider's official model page on 4 December 2026; Spring AI 2.1.0 starters. Model names change every few months, so check the pages before an interview. The worked example runs on Java 21. **Prerequisites:** steps 1 and 6 of this topic.

## A snapshot, and why it will be wrong soon

These are the current models each provider's own documentation listed on 4 December 2026. Treat them as an example of how to talk about the landscape, not as facts to memorise.

| Provider | Current models (as listed) | Stated facts | Spring AI 2.1 starter |
|---|---|---|---|
| Anthropic | `claude-opus-5-5`, `claude-sonnet-5-5`, `claude-haiku-5-5`, `claude-fable-5-2` | 1M-token context; all current models support tool use and vision | `spring-ai-starter-model-anthropic` |
| OpenAI | `gpt-6.2-astra`, `gpt-6.2-sol`, `gpt-6.1-terra`, `gpt-6-luna`; open-weight `gpt-oss-120b` | 1.05M context for the flagships; `gpt-oss-120b` under Apache 2.0 with a 131,072-token context | `spring-ai-starter-model-openai` |
| Google (Gemini API) | `gemini-4-carbon`, `gemini-4-neon`, `gemini-4-hydrogen` | 1M input tokens; `gemini-4-argon` is deprecated and routes to carbon from 15 December 2026 | `spring-ai-starter-model-google-genai` |
| Mistral AI | Mistral Large 4 (`mistral-large-4-0`), Mistral Small 4 (`mistral-small-2603`) | Small 4's weights are under Apache 2.0; Large 4's under the Mistral Ecosystem Open Weight License | `spring-ai-starter-model-mistral-ai` |

Other families with official pages: Meta's Llama models (each under its own licence, such as the Llama 4 License), DeepSeek's API models, Alibaba's Qwen open-weight models on Hugging Face, and Cohere's Command, Embed and Rerank models. Amazon Bedrock hosts many of these behind one API (`spring-ai-starter-model-bedrock-converse`).

In an interview, the strong answer is not the list. It is: "These were current when I last checked. I keep model IDs in configuration and choose with our evaluation set, because the list changes every few months and retirements follow the provider's schedule, not ours."

## How to choose a model

1. **Quality on your task.** Run your golden set (step 6) on two or three candidates. Public leaderboards measure other tasks.
2. **Capabilities.** Tool calling, provider-native structured output, image or audio input, and the context length you really need. Long context costs tokens on every call, and retrieval is often better than stuffing.
3. **Cost.** Input and output tokens are priced separately (output usually costs more), and prompt caching discounts repeated prefixes. Compute cost per request for your real prompt sizes.
4. **Latency.** Time to first token and output tokens per second. Smaller models are faster; streaming hides some of it.
5. **Data and compliance.** Where the data is processed (region), retention terms, contracts, and whether data may leave your network at all.
6. **Operations.** Rate limits, availability, deprecation schedules, and support.

**Open-weight models** (the weights are downloadable, under the model's licence) let you run inference in your own network: data never leaves, there is no per-token price, and you control upgrades. You pay instead for GPUs, serving software and the people to run them. Read each licence: "open weights" does not always mean an OSI-approved open-source licence.

## Local models from Java

- **Ollama** runs models on a laptop or server with an HTTP API on port 11434, and an OpenAI-compatible endpoint under `/v1`. Spring AI's `spring-ai-starter-model-ollama` connects to it.
- **Docker Model Runner** is another chat-model integration listed in the Spring AI 2.1 reference.
- **In the JVM:** Spring AI's ONNX Transformers integration (`spring-ai-starter-model-transformers`) computes embeddings locally.
- **GPU serving** for production traffic usually means a server such as vLLM; the LLMs topic ("LLMOps") covers it.

Local models are ideal for development and CI smoke tests: no keys, no cost, no data leaving the laptop. Test the production model too, because behaviour differs.

## Keep models swappable

- Model IDs and options in configuration, per feature.
- Business code depends on `ChatClient` or your own port, never on provider classes.
- Provider-specific options isolated in configuration or one adapter class.
- An evaluation run per candidate model; a release gate before a switch.
- A fallback model for outages, tested regularly.

## Starter questions

**Q: What is the difference between a hosted model and an open-weight model?**
A hosted model runs on the provider's infrastructure and you pay per token. An open-weight model's weights can be downloaded and run on your own hardware, under the model's licence. Open weights give control over data and upgrades; hosted models give zero operations and usually the most capable models.

**Q: What is a context window?**
The maximum number of tokens (prompt plus output) a model handles in one call. Several current flagships list about a million tokens. Bigger isn't free: every token is billed and adds latency, and answers can degrade when the relevant part is buried.

**Q: Name the main model providers.**
Name a few, say when you checked, and name the families rather than guessing version numbers: Anthropic's Claude, OpenAI's GPT models, Google's Gemini, Mistral, Meta's Llama, plus open-weight families such as Qwen and DeepSeek.

## Beginner questions

**Q: How do you switch a Spring AI application from one provider to another?**
Swap the starter and its properties (API key, model ID). Code that uses `ChatClient` doesn't change. Then rerun the evaluation suite, because prompts, tool calling and structured output behave differently across models.

**Q: How do you run a model locally for development?**
Install Ollama, pull a model, and use `spring-ai-starter-model-ollama` with a Spring profile for local runs. Keep the production model behind the same `ChatClient`, and run the golden set against the production model before release.

**Q: Why not always use the biggest model?**
Cost and latency. Many tasks (classification, extraction, short summaries) are handled by a small model at a fraction of the price and time. Route by task, and prove with the evaluation set that the small model passes.

## Intermediate questions

**Q: How do you estimate the monthly cost of a feature?**
Requests per month × (input tokens × input price + output tokens × output price), with prices from the provider's pricing page, and token counts measured from real traffic (Spring AI's `gen_ai.client.token.usage` metric). Subtract cache discounts for repeated prefixes. Add embedding and re-ranking calls.

**Q: When would you choose an open-weight model?**
When data must not leave your network, when volume makes per-token pricing more expensive than GPUs, when you need to pin a model version for years, or when you will fine-tune. Not when you lack the people to operate GPU serving, or when the best hosted model is needed for quality.

**Q: The provider deprecates your model in six weeks. What do you do?**
Shortlist replacements, run the golden set on each, fix prompts where the new model behaves differently, compare cost and latency, then switch through configuration behind a feature flag, watching quality and error metrics.

## Final-round questions

**Q: A bank wants an assistant but customer data may not leave the EU. Options?**
A hosted model in an EU region with contractual guarantees on processing and retention; a cloud platform's managed models deployed in an EU region; or an open-weight model in the bank's own data centre. Compare on the evaluation set, cost, and the bank's risk appetite, and redact personal data either way.

**Q: How do you avoid lock-in to one model provider?**
Depend on the abstraction, keep provider options at the edges, keep prompts portable (no reliance on one provider's undocumented behaviour), keep evaluation data and traces in your own stores, and run a second provider regularly so the fallback stays real.

**Q: Design routing across three models.**
A router that chooses by task type and constraints (context needed, tools, region), then the cheapest model that meets the quality bar on that task's golden set. Fallback on errors and timeouts. Log the chosen model per request, and review cost and quality per route monthly. The worked example is the decision core.

## Worked example

A router that filters models by hard constraints, then picks the cheapest. Names and numbers are placeholders: real IDs live in configuration, prices on pricing pages, and quality scores from your own golden set. Save as `ModelRouter.java`.

```java
import java.util.Comparator;
import java.util.List;
import java.util.Optional;
import java.util.Set;

public class ModelRouter {

    /**
     * What you know about a model, from the provider's model page and your own evaluation.
     * Names are placeholders: real IDs live in configuration, because they change every few months.
     */
    record Model(String name, int contextTokens, boolean toolCalling, Set<String> regions,
                 double costPerMillionIn, double costPerMillionOut, double evalScore) {}

    /** What one feature needs. */
    record Need(String feature, int promptTokens, int outputTokens, boolean needsTools, String region, double minEvalScore) {}

    static double costPerThousandRequests(Model m, Need n) {
        return 1_000 * (n.promptTokens() * m.costPerMillionIn() + n.outputTokens() * m.costPerMillionOut()) / 1_000_000;
    }

    static Optional<Model> choose(List<Model> models, Need n) {
        return models.stream()
                .filter(m -> m.contextTokens() >= n.promptTokens() + n.outputTokens())
                .filter(m -> !n.needsTools() || m.toolCalling())
                .filter(m -> m.regions().contains(n.region()))
                .filter(m -> m.evalScore() >= n.minEvalScore())
                .min(Comparator.comparingDouble(m -> costPerThousandRequests(m, n)));
    }

    public static void main(String[] args) {
        // Illustrative numbers only. Take prices from the provider's pricing page and scores from your own golden set.
        List<Model> models = List.of(
                new Model("hosted-large", 1_000_000, true, Set.of("us", "eu"), 5.00, 25.00, 0.93),
                new Model("hosted-small", 200_000, true, Set.of("us", "eu"), 1.00, 5.00, 0.86),
                new Model("local-open-weight-8b", 32_000, false, Set.of("on-prem"), 0.0, 0.0, 0.78));

        List<Need> needs = List.of(
                new Need("ticket classification", 800, 5, false, "eu", 0.85),
                new Need("agent with tools", 12_000, 800, true, "eu", 0.90),
                new Need("contract review, whole file", 400_000, 2_000, false, "eu", 0.90),
                new Need("PII redaction, data stays on-prem", 2_000, 400, false, "on-prem", 0.75),
                new Need("long report, on-prem only", 100_000, 4_000, false, "on-prem", 0.75));

        for (Need n : needs) {
            String choice = choose(models, n)
                    .map(m -> m.name() + (m.costPerMillionIn() == 0
                            ? " (no per-token price: you pay for the hardware)"
                            : String.format(" ($%.2f per 1,000 requests)", costPerThousandRequests(m, n))))
                    .orElse("no model qualifies: change the design (chunk, summarise) or the constraint");
            System.out.printf("%-34s -> %s%n", n.feature(), choice);
        }
    }
}
```

Run `java ModelRouter.java`. Expected output:

```text
ticket classification              -> hosted-small ($0.83 per 1,000 requests)
agent with tools                   -> hosted-large ($80.00 per 1,000 requests)
contract review, whole file        -> hosted-large ($2050.00 per 1,000 requests)
PII redaction, data stays on-prem  -> local-open-weight-8b (no per-token price: you pay for the hardware)
long report, on-prem only          -> no model qualifies: change the design (chunk, summarise) or the constraint
```

The agent needed the large model only because the small one missed the quality bar. The whole-file contract review costs about $2 per request: a sign to retrieve the relevant clauses instead. The last line is a design conversation, not a model choice.

## Practise it

**Practice:** Pick one feature you know. Write its `Need`: prompt and output tokens measured from real requests, tools, region and the minimum score. Then open two providers' model and pricing pages, fill in two real `Model` rows (with the date you checked), and say which you would choose and what would change your mind.

## References
- [Anthropic: models overview](https://platform.claude.com/docs/en/models/overview)
- [OpenAI: models](https://developers.openai.com/api/docs/models)
- [OpenAI gpt-oss-120b model card (open weights)](https://huggingface.co/openai/gpt-oss-120b)
- [Google AI Studio: Gemini models](https://aistudio.google.com/docs/models)
- [Mistral AI: models](https://docs.mistral.ai/models)
- [Ollama documentation](https://docs.ollama.com/)
