**Baseline:** Spring AI 2.1.0 on Spring Boot 4.2.x (Java 17 or later). The worked example runs on Java 21 with a stub model. **Prerequisites:** step 1 of this topic, and Spring Boot beans and auto-configuration (the Java Interviews track, step 11).

## The pieces

- **`ChatModel`**: the port to one provider. `ChatResponse call(Prompt prompt)` is its one abstract method.
- **`ChatClient`**: the fluent API for application code. It builds the prompt, runs the **advisor chain**, calls the model and converts the answer.
- **Advisors**: interceptors around the model call: memory, RAG, tool calling, safety, logging.

With a model starter on the class path, Spring Boot auto-configures a **prototype** `ChatClient.Builder` bean. Inject it, set defaults (system prompt, advisors, tools) and build one `ChatClient` per use case.

`ChatClient.create(chatModel)` and `ChatClient.builder(chatModel)` also work, but the reference warns that they bypass the auto-configured builder, so observability and `ChatClientBuilderCustomizer` beans are ignored. With several `ChatModel` beans, the auto-configured builder can't choose one: inject `ChatClientBuilderConfigurer` to build each client, and mark one `@Primary` or inject by `@Qualifier`.

## The fluent call

A call reads `chatClient.prompt().system(...).user(...).call().content()`; the worked example shows a full one.

- **`call()` is lazy.** It only chooses synchronous mode. The model is invoked by `content()`, `chatResponse()`, `entity(...)`, `responseEntity(...)` or `chatClientResponse()`.
- **`chatResponse()`** adds metadata (token usage, finish reason). **`responseEntity(...)`** returns that and the entity. **`chatClientResponse()`** also carries the advisor context, such as the documents RAG retrieved.
- **`stream().content()`** returns a `Flux<String>`. The reference says streaming is supported only through the reactive stack, so a servlet application must also include WebFlux.

**Templates.** `{name}` placeholders are rendered by `StTemplateRenderer` (StringTemplate). If a prompt contains JSON braces, switch to `<` and `>` delimiters with its builder. A renderer set on the `ChatClient` doesn't apply to templates inside advisors.

## Advisors

An advisor implements `CallAdvisor` (`adviseCall(ChatClientRequest, CallAdvisorChain)`) and/or `StreamAdvisor` (`adviseStream(...)` returning a `Flux`). It can change the request, call `chain.nextCall(request)`, then inspect or change the response.

**Order:** advisors are `Ordered`. The lowest `getOrder()` runs **first on the way in and last on the way out**, like a stack. Equal orders have no guaranteed sequence.

Built-in advisors you should be able to name: `QuestionAnswerAdvisor` and `RetrievalAugmentationAdvisor` (RAG, step 4), `SessionMemoryAdvisor` and `SessionTurnAdvisor` (session memory, new in 2.1), `VectorStoreChatMemoryAdvisor`, `ToolCallingAdvisor` (registered automatically by `ChatClient`), `SafeGuardAdvisor` and `SimpleLoggerAdvisor` (logs at DEBUG).

## Structured output

`.entity(Triage.class)` generates a JSON Schema from the type, appends format instructions to the prompt, and parses the reply into the record. `.entity(new ParameterizedTypeReference<List<Triage>>() {})` handles generic types.

The reference is blunt: the default `.entity(...)` "has no guarantees". The model is asked for JSON, not forced. Two options make it robust:

- **`spec.useProviderStructuredOutput()`** sends the schema to the provider as an API-level constraint, if the provider supports it.
- **`spec.validateSchema()`** validates the reply against the schema and, on failure, re-issues the call with the error appended. `StructuredOutputValidationAdvisor` allows 3 repeat attempts by default, so a reply that keeps failing costs up to 4 calls.

In 2.1, if the provider filtered the reply and it can't be converted, `entity(...)` throws `ContentFilteredException`; `responseEntity(...)` returns a `null` entity instead.

## Memory: chat memory became session memory

A model is stateless: every call must carry the conversation it needs. In 2.1, `ChatMemory`, `MessageWindowChatMemory`, `MessageChatMemoryAdvisor` and the chat-memory repositories are **deprecated for removal in 3.0.0**. Their replacement is **session memory**: an append-only log of events per session (`SessionService`, `InMemorySessionRepository` or a JDBC repository), with **compaction** that writes summaries or keeps a window of recent turns without deleting the log.

You add them with `SessionAdvisors.builder(sessionService)...build()` as default advisors, and pass `SessionAdvisors.session(sessionId)` on each call. Omitting the session id throws `IllegalStateException`, because a shared default session would silently merge different users' histories.

## Starter questions

**Q: What is the difference between `ChatModel` and `ChatClient`?**
`ChatModel` is the provider port: one `call(Prompt)`, one `stream(Prompt)`. `ChatClient` is the application API on top: fluent prompt building, templates, the advisor chain (memory, RAG, tools, logging), and conversion to Java types. Application code uses `ChatClient`. You implement `ChatModel` only for a new provider or a test stub.

**Q: What is an advisor?**
An interceptor around the model call, like a servlet filter or an AOP around-advice. It can modify the request (add context, history or instructions), call the next advisor, and inspect or modify the response. RAG, memory and tool calling are all advisors.

**Q: What does `.entity(MyRecord.class)` do?**
It derives a JSON Schema from the record, adds format instructions to the prompt, and parses the model's JSON reply into the record. It is best effort unless you add provider-native structured output or schema validation.

## Beginner questions

**Q: Where do you create the `ChatClient`, and how many?**
At start-up, from the injected `ChatClient.Builder`: one bean per use case, each with its own defaults. It is reusable. `ChatClient.create(model)` skips the auto-configured observability and customisers.

**Q: How do you stream tokens to a browser from a Spring MVC app?**
`chatClient.prompt().user(q).stream().content()` returns `Flux<String>`. Return it as server-sent events, with `spring-boot-starter-webflux` on the class path, as the reference requires. Structured output and streaming don't combine directly: aggregate the stream, then convert.

**Q: How do you keep a conversation's context?**
In 2.1, with session memory advisors and a session id on every call. Compaction keeps the prompt within the context window, and the full log stays for audit.

## Intermediate questions

**Q: In what order do advisors run, and why does it matter?**
Lowest order first on the request, last on the response. A logging advisor placed first sees the request before any advisor changes it; placed last, it sees exactly what the model received. Since 2.0, the chat-memory advisors run at `HIGHEST_PRECEDENCE + 200`, outside `ToolCallingAdvisor` (`+300`), so memory stores the final exchange rather than every tool round trip. Session memory in 2.1 splits the job:
`SessionTurnAdvisor` (`+200`) wraps the whole turn and runs compaction, while `SessionMemoryAdvisor` (`+1000`) runs
inside the tool loop, once per round, so the session log also records tool calls and their results.

**Q: `.entity()` sometimes fails to parse. What do you do?**
Find out why: markdown fences, extra text, a truncated reply (`FinishReasonCategory.TRUNCATED` in 2.1) or a filtered one. Then use `useProviderStructuredOutput()` where supported, `validateSchema()` for self-correcting retries, a larger output limit, and an explicit fallback path.

**Q: Model options are immutable in 2.x. How do you change one setting for one call?**
Derive a new instance with `options.mutate()....build()` (`copy()` and `fromOptions()` were removed in 2.0) and pass it with `.options(...)` on that call. Immutable options can be shared safely by every request thread of a singleton bean, for the same reason you prefer immutable value objects anywhere in concurrent code.

## Final-round questions

**Q: Design multi-tenant chat for 50,000 users.**
One `ChatClient` bean. A session per conversation, its owner stored as session metadata, and an ownership check before every call. JDBC session repository, compaction by turn count, and a scheduled `deleteExpiredSessions`. Per-tenant token budgets in an advisor. Prompt and completion logging stays off (Spring AI's default) because it can expose personal data.

**Q: How do you unit test code that uses `ChatClient`?**
Build it from a stub `ChatModel` that records prompts and returns canned replies, as the worked example does. Assert on what your code sent and on how it handles each reply: valid, malformed, filtered or empty. Model quality belongs in the evaluation suite (step 6), against the real model.

**Q: When would you write your own advisor?**
For behaviour every call of a client needs: tenant budgets, PII redaction, audit records, prompt-version tags. Keep it stateless (it is shared), implement the stream variant too if the client streams, and choose its order on purpose.

## Worked example

A triage service maps a model's reply to a record, through a custom advisor. The test uses a stub model, so it needs no API key. The project is a Spring Boot 4.2 scaffold plus `spring-ai-client-chat` 2.1.0 and `spring-boot-starter-test`.

Save as `src/main/java/com/example/triage/TriageService.java`:

```java
package com.example.triage;

import org.springframework.ai.chat.client.ChatClient;
import org.springframework.ai.chat.client.ChatClientRequest;
import org.springframework.ai.chat.client.ChatClientResponse;
import org.springframework.ai.chat.client.advisor.api.CallAdvisor;
import org.springframework.ai.chat.client.advisor.api.CallAdvisorChain;
import org.springframework.stereotype.Service;

@Service
public class TriageService {

    public enum Category { BILLING, TECHNICAL, ACCOUNT, OTHER }

    public record Triage(Category category, int priority, String summary) {}

    /** Logs each call; lower order values run earlier on the way in. */
    static class AuditAdvisor implements CallAdvisor {
        @Override public String getName() { return "audit"; }
        @Override public int getOrder() { return 0; }

        @Override
        public ChatClientResponse adviseCall(ChatClientRequest request, CallAdvisorChain chain) {
            System.out.println("audit: request with " + request.prompt().getInstructions().size() + " messages");
            ChatClientResponse response = chain.nextCall(request);
            System.out.println("audit: response received");
            return response;
        }
    }

    private final ChatClient chatClient;

    // In a Spring Boot app, the ChatClient.Builder bean is auto-configured from the ChatModel.
    public TriageService(ChatClient.Builder builder) {
        this.chatClient = builder
                .defaultSystem("You triage support tickets for {product}. Never invent account data.")
                .defaultAdvisors(new AuditAdvisor())
                .build();
    }

    public Triage triage(String product, String ticket) {
        return chatClient.prompt()
                .system(s -> s.param("product", product))
                .user(u -> u.text("Triage this ticket: {ticket}").param("ticket", ticket))
                .call()
                .entity(Triage.class);
    }
}
```

Save as `src/test/java/com/example/triage/TriageServiceTest.java`:

```java
package com.example.triage;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.ArrayList;
import java.util.List;

import org.junit.jupiter.api.Test;
import org.springframework.ai.chat.client.ChatClient;
import org.springframework.ai.chat.messages.AssistantMessage;
import org.springframework.ai.chat.messages.Message;
import org.springframework.ai.chat.model.ChatModel;
import org.springframework.ai.chat.model.ChatResponse;
import org.springframework.ai.chat.model.Generation;
import org.springframework.ai.chat.prompt.Prompt;

class TriageServiceTest {

    /** A fake model: records every prompt and returns a canned reply. No network, no API key. */
    static class StubChatModel implements ChatModel {
        final List<Prompt> prompts = new ArrayList<>();
        private final String reply;

        StubChatModel(String reply) { this.reply = reply; }

        @Override
        public ChatResponse call(Prompt prompt) {
            prompts.add(prompt);
            return new ChatResponse(List.of(new Generation(new AssistantMessage(reply))));
        }
    }

    @Test
    void mapsTheModelReplyToARecord() {
        var model = new StubChatModel("""
                {"category": "BILLING", "priority": 2, "summary": "Charged twice for one order"}""");
        var service = new TriageService(ChatClient.builder(model));

        TriageService.Triage result = service.triage("Sarvaikam Learn", "I was charged twice!");

        System.out.println("result: " + result);
        Prompt sent = model.prompts.get(0);
        for (Message m : sent.getInstructions()) {
            String text = m.getText();
            System.out.println(m.getMessageType() + ": " + text.lines().findFirst().orElse(""));
        }
        System.out.println("format instructions added: " + sent.getUserMessage().getText().contains("JSON Schema"));

        assertThat(result.category()).isEqualTo(TriageService.Category.BILLING);
        assertThat(result.priority()).isEqualTo(2);
    }
}
```

Run `mvn -q test`. Expected output:

```text
audit: request with 2 messages
audit: response received
result: Triage[category=BILLING, priority=2, summary=Charged twice for one order]
SYSTEM: You triage support tickets for Sarvaikam Learn. Never invent account data.
USER: Triage this ticket: I was charged twice!
format instructions added: true
```

Both templates were rendered, the advisor wrapped the call, and `.entity(...)` added JSON Schema instructions to the user message, then parsed the reply.

## Practise it

**Practice:** Make the stub reply with `"category": "REFUNDS"`, a value the enum lacks. Read the exception, then make `triage` return category `OTHER`, flagged for review, instead of failing. Where would `validateSchema()` help, and where not?

## References
- [Spring AI: Chat Client API](https://docs.spring.io/spring-ai/reference/api/chatclient.html)
- [Spring AI: Advisors](https://docs.spring.io/spring-ai/reference/api/advisors.html)
- [Spring AI: Structured output](https://docs.spring.io/spring-ai/reference/api/structured-output.html)
- [Spring AI: Session memory with ChatClient](https://docs.spring.io/spring-ai/reference/api/session/chat-client.html)
