**Baseline:** Spring AI 2.1.0 (MCP Java SDK 2.2.0) on Spring Boot 4.2.x; MCP specification revision 2026-07-28. The worked example runs on Java 21 with a scripted model. **Prerequisites:** steps 2 and 4 of this topic. The LLMs topic ("Tool calling, agents and MCP") explains MCP with the Python SDK.

## How tool calling works in Spring AI

The model never runs your code. It returns a **tool call** (a name and JSON arguments), and Spring AI runs it:

1. `ChatClient` sends the request with each tool's name, description and input JSON Schema.
2. The model answers with text, or with tool calls.
3. The **`ToolCallingAdvisor`**, registered automatically, has the `ToolCallingManager` run each `ToolCallback` and append the results.
4. The conversation goes back to the model, until a reply has no tool calls.

Since 2.0, `ChatModel.call()` no longer runs this loop; it returns the raw tool calls.

**Defining tools.** Annotate methods with `@Tool(description = ...)` and parameters with `@ToolParam`, and pass the object with `.tools(...)` or `.defaultTools(...)`. The description is what the model reads, so say when to use the tool. `FunctionToolCallback.builder(name, function)` wraps a `Function`, and `returnDirect = true` returns a result to the caller without another model call.

**Controls:** `ToolContext` passes values (a tenant id) to the tool without sending them to the model. Per turn, the manager caps calls at 40 per tool and 150 in total by default (`spring.ai.tools.limits.*`). New in 2.1, `@Tool(requiresConfirmation = true)` pauses the loop until a person allows or denies the call.

## MCP in Spring AI

The **Model Context Protocol** standardises how an application (the host) discovers and calls tools, reads resources and uses prompt templates from servers. Its current revision, 2026-07-28, is stateless: no initialisation handshake and no session, and each request is self-contained, with capabilities negotiated per request.

| | Spring AI 2.1 |
|---|---|
| Client starters | `spring-ai-starter-mcp-client` (STDIO, plus Streamable HTTP and SSE over the JDK `HttpClient`), `spring-ai-starter-mcp-client-webflux` (STDIO, plus Streamable HTTP, stateless Streamable HTTP and SSE over WebFlux) |
| Server starters | `spring-ai-starter-mcp-server` (STDIO), `spring-ai-starter-mcp-server-webmvc`, `spring-ai-starter-mcp-server-webflux` |
| Choosing the protocol | `spring.ai.mcp.server.protocol=STREAMABLE` (the default), `STATELESS`, `MODERN` (the 2026-07-28 revision) or the legacy `SSE`; clients opt in per connection with `protocol: MODERN` |
| Server annotations | `@McpTool` with `@McpToolParam`, `@McpResource`, `@McpPrompt`, `@McpComplete` |
| MCP tools in a `ChatClient` | The client auto-configures a `SyncMcpToolCallbackProvider`; register the provider with `defaultToolCallbacks(provider)` |

Security is the interview follow-up. Each server gets least privilege. Tool output and tool descriptions from servers you don't control are untrusted input that can carry prompt injection. Actions that change data or spend money need confirmation.

## Agentic patterns

Spring AI's "Building effective agents" guide follows Anthropic's article of that name. **Workflows** run LLM calls through code paths you define; **agents** let the model direct its own steps.

| Pattern | What it does | Java shape |
|---|---|---|
| Chain | Each step's output feeds the next prompt | A loop over prompts |
| Parallelisation | Independent subtasks at once, then aggregate | Virtual threads or `CompletableFuture` |
| Routing | Classify the input, then send it to a specialised prompt or model | A classifier call (step 7), then a `Map` of handlers |
| Orchestrator-workers | A model plans subtasks; workers do them; results are combined | Structured output for the plan, parallel workers |
| Evaluator-optimiser | One model generates, another grades and feeds back, until good enough | A bounded loop with a judge (step 6) |

Routing, in plain Spring AI code:

```java
enum Route { BILLING, TECHNICAL, GENERAL }
record Decision(Route route) {}

String answer(String ticket) {
    Route route = router.prompt().user(ticket).call().entity(Decision.class).route();
    return switch (route) {
        case BILLING -> billing.prompt().user(ticket).call().content();
        case TECHNICAL -> technical.prompt().user(ticket).call().content();
        case GENERAL -> general.prompt().user(ticket).call().content();
    };
}
```

**Elsewhere.** CrewAI's role-based crews map to orchestrator-workers. LangChain4j's `langchain4j-agentic` module, which its documentation calls experimental, offers `sequenceBuilder`, `parallelBuilder`, `loopBuilder` and `conditionalBuilder` workflows over a shared `AgenticScope`. LangGraph is the last final-round question below.

## Starter questions

**Q: What is tool calling?**
The model asks the application to run a named function with JSON arguments, then uses the result. The application runs the code, so it stays in control of permissions, validation and side effects.

**Q: What does `@Tool` do in Spring AI?**
It turns a method into a `ToolCallback`: the method name (or `name`) and `description` become the tool definition, and a JSON Schema is generated from its parameters, described with `@ToolParam`.

**Q: What is MCP?**
An open protocol (JSON-RPC 2.0) for connecting an AI application to servers that offer tools, resources and prompts. One MCP server can serve any MCP-capable host, so integrations are written once.

## Beginner questions

**Q: A tool needs the current user's tenant id. How do you pass it?**
Through `ToolContext` (`.toolContext(Map.of("tenantId", tenant))`), which the tool receives as a parameter and which is not sent to the model. Never accept a tenant id as a tool argument: the model, or an injected prompt, would choose it.

**Q: A tool throws an exception. What happens?**
By default a `RuntimeException`'s message goes back to the model as the tool result, so it can retry (`spring.ai.tools.throw-exception-on-error=false`). Checked exceptions and `Error`s are rethrown. Write messages a model can act on, as the worked example does.

**Q: How do you use tools from an MCP server in a `ChatClient`?**
Add `spring-ai-starter-mcp-client`, configure the connection (for example `spring.ai.mcp.client.streamable-http.connections.docs.url`), and register the auto-configured `SyncMcpToolCallbackProvider` with `defaultToolCallbacks(provider)`. Its tools then join the normal tool loop.

## Intermediate questions

**Q: Workflow or agent?**
A workflow when the steps are known: it is cheaper, faster, testable and easier to evaluate. An agent when the path depends on what it finds, such as debugging or multi-hop research. Many production systems are workflows with one agentic step.

**Q: How do you stop an agent looping or overspending?**
Tool-call limits, a token budget in an advisor, timeouts, idempotent tools, and confirmation for side effects. Trace every step so a runaway loop is visible.

**Q: Why might you drive the tool loop yourself with `ToolCallingManager`?**
To own each iteration: gate a call on an external approval step, stream intermediate progress over SSE or WebSocket, apply logic between turns, or stop on a side-channel signal. Opt out per call with `AdvisorParams.toolCallingAdvisorAutoRegister(false)`, then detect the tool calls in each `ChatResponse` and run them with `ToolCallingManager`. When the only need is a person approving single calls, `@Tool(requiresConfirmation = true)` keeps the built-in loop and just pauses it.

## Final-round questions

**Q: Design an agent that can issue refunds.**
Read-only tools (find order, check policy) run freely. `issueRefund` takes only the order id; the amount comes from the order record, the user from `ToolContext`, and it is idempotent by order id. It requires confirmation, re-checks permissions and writes an audit record. Add limits, traces, and evaluation cases with injection attempts in ticket text.

**Q: You are exposing internal services as an MCP server. What do you check?**
Authentication on the HTTP transport and least-privilege scopes per client. Task-shaped tools, not one per endpoint, with clear descriptions and actionable errors. Server-side validation, rate limits, audit logs, no secrets in results, and a decision on which protocol revisions your clients need.

**Q: Map a LangGraph design to Java.**
Nodes become methods or beans; edges become explicit control flow or a state machine; the shared state becomes an immutable record passed between steps and persisted between turns; conditional edges become a routing call. Checkpoints map to storing that state (for example as session events), and human-in-the-loop to a confirmation step.

## Worked example

A `@Tool` bean and a scripted model that first asks for a wrong topic, gets an actionable error back, retries, then answers. It shows the `ToolCallingAdvisor` running the loop with no real model. The project is a Spring Boot 4.2 scaffold plus `spring-ai-client-chat` 2.1.0 and `spring-boot-starter-test`.

Save as `src/main/java/com/example/agent/ProgressTools.java`:

```java
package com.example.agent;

import java.util.Map;

import org.springframework.ai.tool.annotation.Tool;
import org.springframework.ai.tool.annotation.ToolParam;
import org.springframework.stereotype.Component;

@Component
public class ProgressTools {

    public record Progress(String topic, int percent) {}

    private final Map<String, Integer> progress = Map.of("llms", 40, "mlops", 75);

    @Tool(description = "Get the learner's progress, as a percentage, for one topic slug such as 'llms'")
    public Progress getProgress(@ToolParam(description = "Topic slug, lowercase") String topic) {
        Integer percent = progress.get(topic);
        if (percent == null) {
            // A RuntimeException's message goes back to the model, which can correct itself.
            throw new IllegalArgumentException("unknown topic '" + topic + "'; known topics: llms, mlops");
        }
        return new Progress(topic, percent);
    }
}
```

Save as `src/test/java/com/example/agent/ToolLoopTest.java`:

```java
package com.example.agent;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;

import org.junit.jupiter.api.Test;
import org.springframework.ai.chat.client.ChatClient;
import org.springframework.ai.chat.messages.AssistantMessage;
import org.springframework.ai.chat.messages.AssistantMessage.ToolCall;
import org.springframework.ai.chat.messages.Message;
import org.springframework.ai.chat.messages.ToolResponseMessage;
import org.springframework.ai.chat.model.ChatModel;
import org.springframework.ai.chat.model.ChatResponse;
import org.springframework.ai.chat.model.Generation;
import org.springframework.ai.chat.prompt.ChatOptions;
import org.springframework.ai.chat.prompt.Prompt;
import org.springframework.ai.model.tool.ToolCallingChatOptions;

class ToolLoopTest {

    /** A scripted model: asks for a wrong topic, then the right one, then answers. */
    static class ScriptedModel implements ChatModel {
        int calls;

        // Real providers' options implement ToolCallingChatOptions; that is how tools reach the model.
        @Override
        public ChatOptions getOptions() {
            return ToolCallingChatOptions.builder().build();
        }

        @Override
        public ChatResponse call(Prompt prompt) {
            calls++;
            var options = (ToolCallingChatOptions) prompt.getOptions();
            System.out.println("model call " + calls + ", tools offered: "
                    + options.getToolCallbacks().stream().map(t -> t.getToolDefinition().name()).toList());
            if (calls == 1) {
                String schema = options.getToolCallbacks().getFirst().getToolDefinition().inputSchema();
                System.out.println("  input schema: " + schema.replaceAll("\\s*\\n\\s*", ""));
            }
            List<Message> history = prompt.getInstructions();
            if (history.getLast() instanceof ToolResponseMessage tool) {
                System.out.println("  tool result: " + tool.getResponses().getFirst().responseData());
            }
            AssistantMessage reply = switch (calls) {
                case 1 -> toolCall("call-1", "{\"topic\":\"LLMs\"}");
                case 2 -> toolCall("call-2", "{\"topic\":\"llms\"}");
                default -> new AssistantMessage("You have completed 40% of the LLMs topic.");
            };
            return new ChatResponse(List.of(new Generation(reply)));
        }

        private static AssistantMessage toolCall(String id, String arguments) {
            System.out.println("  model asks for getProgress" + arguments);
            return AssistantMessage.builder()
                    .toolCalls(List.of(new ToolCall(id, "function", "getProgress", arguments)))
                    .build();
        }
    }

    @Test
    void theAdvisorRunsTheToolLoop() {
        ScriptedModel model = new ScriptedModel();
        ChatClient chat = ChatClient.builder(model).defaultTools(new ProgressTools()).build();

        String answer = chat.prompt().user("How far am I in the LLMs topic?").call().content();

        System.out.println("answer: " + answer);
        assertThat(model.calls).isEqualTo(3);
    }
}
```

Run `mvn -q test`. Expected output:

```text
model call 1, tools offered: [getProgress]
  input schema: {"$schema" : "https://json-schema.org/draft/2020-12/schema","type" : "object","properties" : {"topic" : {"type" : "string","description" : "Topic slug, lowercase"}},"required" : [ "topic" ],"additionalProperties" : false}
  model asks for getProgress{"topic":"LLMs"}
model call 2, tools offered: [getProgress]
  tool result: unknown topic 'LLMs'; known topics: llms, mlops
  model asks for getProgress{"topic":"llms"}
model call 3, tools offered: [getProgress]
  tool result: {"topic":"llms","percent":40}
answer: You have completed 40% of the LLMs topic.
```

Three model calls for one `call().content()`: the advisor ran both tool calls, returned the exception message as a tool result, and gave back only the final text.

## Practise it

**Practice:** Add a `resetProgress(String topic)` tool. Mark it so that it can't run without a person's approval, and pass the learner's id through `ToolContext` rather than as an argument. Then explain what the model can and cannot see of that id, and how you would test the denial path.

## References
- [Spring AI: Tool calling](https://docs.spring.io/spring-ai/reference/api/tools.html)
- [Spring AI: Model Context Protocol](https://docs.spring.io/spring-ai/reference/api/mcp/mcp-overview.html)
- [Spring AI: Building effective agents](https://docs.spring.io/spring-ai/reference/api/effective-agents.html)
- [MCP specification, revision 2026-07-28](https://modelcontextprotocol.io/specification/2026-07-28)
- [LangChain4j: Agents](https://docs.langchain4j.dev/tutorials/agents)
