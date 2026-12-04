**Baseline:** Spring AI 2.1.0 (Spring Boot 4.2.x, Java 17 or later), LangChain4j 1.24.1, and Java 21 for the worked example. Versions checked in December 2026. **Who this is for:** Java engineers preparing for a role that mixes Spring services with large language models (LLMs). You should know Spring Boot; the LLMs topic covers how the models themselves work.

## What these interviews test

A "Java GenAI" interview is still a Java interview. Most loops add one or two AI rounds to the usual ones:

| Round | What it tests | Lessons in this track |
|---|---|---|
| Screening | Vocabulary: tokens, embeddings, RAG, tools, hallucination | Steps 1 to 3 |
| Framework round | Spring AI or LangChain4j APIs, and what they do at run time | Steps 2 to 4, 8 |
| Retrieval and evaluation | BM25, hybrid search, metrics, judges | Steps 5 and 6 |
| Applied ML | Classification, when not to use an LLM | Step 7 |
| Senior design | Cost, latency, safety, model choice, observability | Steps 9 and 10 |
| Ecosystem | Java versus Python, and why your team chose one | Step 11 |

The Java Interviews track still applies: proxies, transactions, concurrency and testing come up in every Spring AI design question. Step 11 of that track ("Spring and Spring Boot questions") is the one to revise alongside this topic.

## The Java landscape in one table

| Library | What it is | Current line (December 2026) |
|---|---|---|
| **Spring AI** | Spring's portable API for chat, embedding, image, audio, moderation and (new in 2.1) decision models, plus vector stores, RAG, tools, MCP and Micrometer observability | 2.1.0, for Spring Boot 4.2.x; the 2.0.x line is built on Boot 4.1.x |
| **LangChain4j** | An independent Java library. Its "AI Services" turn an annotated interface into an implementation; it also has RAG, tools, MCP and an experimental agentic module | 1.24.1, with starters for Spring Boot 3.5+ and Boot 4, and integrations for Quarkus, Helidon, Micronaut and Jakarta EE |

Spring AI 1.0 reached general availability in May 2025 and 2.0 in June 2026. The 2.x line moved to Spring Boot 4 and changed several APIs (step 2 lists the ones interviewers ask about). When you answer, **name the version**: "In Spring AI 2.1, `MessageChatMemoryAdvisor` is deprecated in favour of session memory" is a much stronger answer than a description of a blog post from 2024.

## Mapping a Python curriculum to Java

Many GenAI courses teach the Python stack: LangChain chains, RAG, agentic RAG, LangGraph agents, CrewAI crews, and sequential and parallel workflows. Each has a Java answer, and interviewers ask for the mapping.

| Python idea | Spring AI | LangChain4j | This track |
|---|---|---|---|
| A chain (prompt, model, parser) | `ChatClient` fluent call with a template and `.entity(...)` | An AI Service method | Step 2 |
| Memory | Session memory advisors (2.1) | `MessageWindowChatMemory` | Step 2 |
| RAG with any model | `RetrievalAugmentationAdvisor` and a `VectorStore`; swap the model starter (OpenAI, Google GenAI, Ollama...) | `EmbeddingStoreContentRetriever`, `RetrievalAugmentor` | Steps 3 and 4 |
| Agentic RAG | Retrieval exposed as a `@Tool` the model may call | Same, with `@Tool` | Steps 4 and 8 |
| LangGraph state machine | Plain Java control flow around `ChatClient` calls | `langchain4j-agentic` (experimental) | Step 8 |
| CrewAI crew | Orchestrator-workers pattern | Supervisor agent | Step 8 |
| Sequential and parallel workflows | Chain and parallelisation patterns, with virtual threads | `sequenceBuilder`, `parallelBuilder` | Steps 8 and 11 |
| Evaluation | `Evaluator`, `RelevancyEvaluator`, `FactCheckingEvaluator` | Model-based checks | Step 6 |

## The one design idea behind both frameworks

Both frameworks put a **port** between your business code and the model vendor. Your service depends on `ChatModel` (or `ChatClient`), never on a vendor SDK. A starter on the class path supplies the adapter: `spring-ai-starter-model-openai`, `spring-ai-starter-model-anthropic`, `spring-ai-starter-model-ollama`, and so on. This buys you:

- **Swappable models.** Models are renamed and retired every few months. Changing one should be a configuration change, proved by your evaluation set.
- **Testability.** A stub `ChatModel` makes a unit test deterministic and free. Every Spring AI example in this track runs that way.
- **One place for cross-cutting concerns.** Retries, fallbacks, logging and guardrails wrap the port.

The trap: portability is not equivalence. Models behind the same interface differ in tool-calling reliability, structured output, context length and refusals. A swap is safe only when the evaluation suite passes on both.

## How to answer

Use the Java Interviews track's four moves (define, show, trade-off, experience), plus a fifth for AI questions: **how you would measure it**. "I'd add a re-ranker" is weak. "I'd add a re-ranker, then check that recall@5 on our 200-question golden set goes up and p95 latency stays under 800 ms" is strong.

## Starter questions

**Q: What is Spring AI?**
A Spring project that gives Java applications a portable API over AI models and vector stores. It has a fluent `ChatClient`, an advisor chain for cross-cutting behaviour (memory, RAG, tool calling, logging), structured output into Java types, tool calling, MCP client and server support, an ETL pipeline for documents, evaluators, and Micrometer observations. Spring Boot starters auto-configure each provider. Current version: 2.1.0, which needs Spring Boot 4.2.x.

**Q: What is LangChain4j, and how does it differ from Spring AI?**
An independent Java library, not part of the Spring portfolio. Its signature feature is **AI Services**: you declare an interface with `@SystemMessage` and `@UserMessage` annotations, and `AiServices.builder(...)` generates the implementation. Spring AI's centre is a fluent client plus an advisor chain. Both cover the same ground. LangChain4j has a Spring Boot integration with an `@AiService` annotation, and also integrates with Quarkus and other frameworks.

**Q: What does "RAG" mean?**
Retrieval-augmented generation: retrieve relevant documents at question time, put them in the prompt, and ask the model to answer from them. It grounds answers in your data without retraining, and lets you cite sources and enforce access control at retrieval time.

## Beginner questions

**Q: How do you call a model from a Spring Boot service?**
Add a model starter and its properties (for example an API key from an environment variable). Inject the auto-configured `ChatClient.Builder`, build a `ChatClient` once, and call `chatClient.prompt().user(text).call().content()`. Never hard-code keys. Build the client once: it is reusable.

**Q: Why should business code depend on `ChatModel` rather than on a vendor SDK?**
For portability (swap providers by configuration), testability (a stub model in unit tests), and one place for retries, logging and guardrails. The trap is assuming that the swap is free. Each model needs its own evaluation run.

**Q: Which Java version do you need?**
Spring AI 2.1 requires Java 17 or later and Spring Boot 4.2.x. LangChain4j's Spring Boot integration requires Java 17. Java 21 or 25 (both LTS releases) adds virtual threads, which suit I/O-bound model calls (step 11).

## Intermediate questions

**Q: Your company already runs Spring Boot services. Spring AI or LangChain4j?**
Both are viable. Spring AI fits most naturally: the same configuration model, auto-configuration, Micrometer observations and Spring's release and support lifecycle. LangChain4j's declarative AI Services are concise, and it supports several frameworks if the company isn't all-Spring. Decide on concrete needs: which providers and vector stores you use, whether you need MCP, how you want to test, and who supports it. Don't mix both in one service without a reason.

**Q: What changed in Spring AI 2.0 that would break a 1.x application?**
Spring Boot 4 is required. `ChatModel.call()` no longer runs the tool loop: `ChatClient` does it through an auto-registered `ToolCallingAdvisor`, or you drive `ToolCallingManager` yourself. The chat-memory advisors now run outside the tool loop, so memory stores the final exchange rather than every tool round trip. Model options became immutable (`mutate()` instead of `copy()`), and the `.options` segment is deprecated in property keys (`spring.ai.openai.chat.model` replaces `spring.ai.openai.chat.options.model`). Mentioning one or two of these shows you have used the current line.

**Q: Where should prompts live?**
In versioned resources (for example `classpath:prompts/summarise-v3.st`), reviewed like code, with the version recorded in traces and evaluation results. A prompt edit is a release: it needs the evaluation run that a model change needs.

## Final-round questions

**Q: Design the layering of a Spring service that uses an LLM.**
Controller, then an application service that owns the use case, then a narrow port (`TicketSummariser`) implemented with `ChatClient`. Prompts are versioned resources. Advisors handle memory, retrieval and logging. Tools are separate beans with their own authorisation. A configuration class chooses the model per feature. Tests use a stub `ChatModel` for logic, and an evaluation suite (step 6) for quality.

**Q: How do you keep a GenAI feature working when the provider has an outage or renames a model?**
Model IDs in configuration, not code. A fallback model behind the same port, with timeouts and retries on transient errors (429, 5xx) only. An evaluation run that proves the fallback is good enough. Alerts on error rate, and a degraded mode (cached answers or "try later") that the product team has agreed.

**Q: The interviewer asks about a Python framework you haven't used, such as LangGraph. What do you say?**
Map it to what you know: "LangGraph models an agent as a graph of steps with shared state. In Java I'd write that as explicit control flow around `ChatClient` calls, or use LangChain4j's agentic module. The questions I'd ask are the same: where state lives, how a step is retried, and how a human approves a risky action."

## Worked example

The port-and-adapter idea, in plain Java. The business method knows nothing about which model answers, and a decorator adds retry and fallback without changing it. The adapters are stubs, so this runs without an API key.

Save as `PortableChat.java`.

```java
import java.util.List;
import java.util.Map;
import java.util.function.Function;

public class PortableChat {

    /** The port: business code depends on this, never on a vendor SDK. Spring AI's ChatModel plays this role. */
    interface ChatModel {
        String call(String prompt);
    }

    static class RateLimitedException extends RuntimeException {
        RateLimitedException(String message) { super(message); }
    }

    /** Adapters. Real ones wrap a provider's HTTP API; these are stubs so the example runs offline. */
    static ChatModel hosted(int failuresBeforeSuccess) {
        int[] calls = {0};
        return prompt -> {
            if (calls[0]++ < failuresBeforeSuccess) throw new RateLimitedException("429 from hosted provider");
            return "[hosted] " + prompt.length() + " chars received";
        };
    }

    static ChatModel local() {
        return prompt -> "[local] " + prompt.length() + " chars received";
    }

    /** A decorator: retry the primary, then fall back. Business code can't tell the difference. */
    static ChatModel withFallback(ChatModel primary, ChatModel fallback, int attempts) {
        return prompt -> {
            for (int i = 1; i <= attempts; i++) {
                try {
                    return primary.call(prompt);
                } catch (RateLimitedException e) {
                    System.out.println("  attempt " + i + " failed: " + e.getMessage());
                }
            }
            System.out.println("  falling back");
            return fallback.call(prompt);
        };
    }

    /** Business logic: knows nothing about which model answers. */
    static String summarise(ChatModel model, String ticket) {
        return model.call("Summarise this support ticket in one line: " + ticket);
    }

    public static void main(String[] args) {
        // Chosen by configuration, the way a Spring profile or property picks a starter's ChatModel bean.
        Map<String, Function<Integer, ChatModel>> byConfig = Map.of(
                "hosted", failures -> hosted(failures),
                "local", failures -> local(),
                "hosted-with-fallback", failures -> withFallback(hosted(failures), local(), 2));

        String ticket = "Charged twice for the Kafka course.";
        for (String provider : List.of("hosted", "local", "hosted-with-fallback")) {
            int failures = provider.equals("hosted") ? 0 : 3;
            System.out.println(provider + ":");
            System.out.println("  " + summarise(byConfig.get(provider).apply(failures), ticket));
        }
    }
}
```

Run `java PortableChat.java`. Expected output:

```text
hosted:
  [hosted] 78 chars received
local:
  [local] 78 chars received
hosted-with-fallback:
  attempt 1 failed: 429 from hosted provider
  attempt 2 failed: 429 from hosted provider
  falling back
  [local] 78 chars received
```

`summarise` never changed. In Spring AI the same shape appears as a `ChatModel` bean chosen by configuration, with the fallback in your own decorator or advisor.

## Practise it

**Practice:** Draw a two-column table for a feature you know (for example "summarise a support ticket"). In the left column, list every place a vendor detail could leak into business code: model ID, API key, prompt format, error types, token limits. In the right column, write where each one should live instead (configuration, adapter, advisor, prompt resource). Then answer aloud, in under two minutes: "How would you switch this feature to a different provider safely?"

## References
- [Spring AI reference documentation](https://docs.spring.io/spring-ai/reference/index.html)
- [Spring AI upgrade notes](https://docs.spring.io/spring-ai/reference/upgrade-notes.html)
- [Spring AI 2.0.0 GA announcement](https://spring.io/blog/2026/06/12/spring-ai-2-0-0-GA-available-now)
- [LangChain4j introduction](https://docs.langchain4j.dev/intro)
