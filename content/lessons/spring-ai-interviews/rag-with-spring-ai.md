**Baseline:** Spring AI 2.1.0 (`spring-ai-rag` and `spring-ai-vector-store-advisor`) on Spring Boot 4.2.x. The worked example runs on Java 21 with stub models. **Prerequisites:** steps 2 and 3 of this topic. The LLMs topic ("Embeddings and RAG") covers why RAG works; this lesson is about building it in Spring.

## Naive, advanced and agentic RAG

- **Naive RAG:** embed the question, take the top-k chunks, paste them into the prompt, generate. It fails on follow-up questions ("and what about refunds?"), vague wording, and questions whose answer is spread over several documents.
- **Advanced (modular) RAG** adds stages around retrieval: rewrite or expand the query before, filter and re-rank the documents after, and control how the context is injected. Spring AI's design follows the *Modular RAG* paper (Gao and others, 2024).
- **Agentic RAG** gives the model retrieval as a **tool**. The model decides whether to search, what to search for, and whether to search again. It handles multi-hop questions, at the price of more model calls and less predictability.

## Two advisors

| | `QuestionAnswerAdvisor` | `RetrievalAugmentationAdvisor` |
|---|---|---|
| Artifact | `spring-ai-vector-store-advisor` | `spring-ai-rag` |
| Shape | One vector search plus a prompt template | A pipeline of pluggable modules |
| Customise | `SearchRequest` (top-k, threshold, filter) and a `PromptTemplate` that must contain `query` and `question_answer_context` | Query transformers, expander, retriever, joiner, post-processors, augmenter |
| Per-request filter | `.advisors(a -> a.param(QuestionAnswerAdvisor.FILTER_EXPRESSION, "type == 'Spring'"))` | `VectorStoreDocumentRetriever.builder().filterExpression(...)` takes a fixed expression or a `Supplier<Filter.Expression>` |

Start with `QuestionAnswerAdvisor` for a simple Q&A bot. Move to `RetrievalAugmentationAdvisor` when you need conversation-aware queries, several retrievers or re-ranking.

## The modules of `RetrievalAugmentationAdvisor`

| Stage | Interface | Implementations in 2.1 |
|---|---|---|
| Pre-retrieval: transform | `QueryTransformer` | `CompressionQueryTransformer` (history plus follow-up into a standalone query), `RewriteQueryTransformer`, `TranslationQueryTransformer` |
| Pre-retrieval: expand | `QueryExpander` | `MultiQueryExpander` (several variants; keeps the original by default) |
| Retrieval | `DocumentRetriever` | `VectorStoreDocumentRetriever` (top-k, threshold, metadata filter) |
| Join | `DocumentJoiner` | `ConcatenationDocumentJoiner` (keeps the first of any duplicate) |
| Post-retrieval | `DocumentPostProcessor` | `DecisionDocumentFilter`, `DecisionDocumentReranker` (new in 2.1, using a decision model) |
| Generation | `QueryAugmenter` | `ContextualQueryAugmenter` |

```java
Advisor rag = RetrievalAugmentationAdvisor.builder()
        .queryTransformers(RewriteQueryTransformer.builder().chatClientBuilder(chatClientBuilder).build())
        .documentRetriever(VectorStoreDocumentRetriever.builder()
                .vectorStore(vectorStore).similarityThreshold(0.5).topK(5).build())
        .queryAugmenter(ContextualQueryAugmenter.builder().allowEmptyContext(false).build())
        .build();
```

Two details interviewers like:
- The transformers call a model themselves. The reference recommends a low temperature (for example 0.0) for the `ChatClient.Builder` you give them, and each one adds latency and cost to every question.
- **Empty context.** By default, when retrieval finds nothing, `ContextualQueryAugmenter` replaces the question with an instruction to say the query is outside the knowledge base. `allowEmptyContext(true)` lets the model answer from its own knowledge instead. The worked example shows both paths.

The retrieved documents are returned in the advisor context under `RetrievalAugmentationAdvisor.DOCUMENT_CONTEXT`, which is how you build citations and how the evaluators in step 6 get the context.

## Agentic RAG in Spring AI

Expose retrieval as a tool (step 8) and let the model call it:

```java
class KnowledgeBaseTools {
    @Tool(description = "Search the product documentation. Use short keyword queries; call again to refine.")
    List<String> searchDocs(@ToolParam(description = "search query") String query) { ... }
}
```

The `ToolCallingAdvisor` runs the loop, and Spring AI caps it: by default 40 calls per tool and 150 tool calls in total per turn (`spring.ai.tools.limits.*`). Past a limit it throws `ToolCallLimitExceededException`, unless `on-limit-exceeded` is `RETURN_ERROR_RESPONSE`, which tells the model about the rejection instead. Apply the tenant filter **inside** the tool, from the authenticated user, never from an argument the model supplies.

## Starter questions

**Q: What problem does RAG solve?**
A model knows only its training data. RAG retrieves current, private documents at question time and puts them in the prompt, so answers are grounded and citable, without retraining. It also lets you enforce access control at retrieval.

**Q: What does `QuestionAnswerAdvisor` do?**
Before the call, it runs a similarity search with the user's text, and renders a template that combines the question with the retrieved documents. It needs `spring-ai-vector-store-advisor`, and its template must contain the `query` and `question_answer_context` placeholders.

**Q: What is agentic RAG?**
Retrieval offered to the model as a tool. The model decides when and what to retrieve, can retrieve several times, and can combine results. It suits multi-step questions and costs more calls.

## Beginner questions

**Q: How do you restrict retrieval to the current user's documents?**
Metadata filters. For `QuestionAnswerAdvisor`, pass `QuestionAnswerAdvisor.FILTER_EXPRESSION` as an advisor parameter on each request, built from the authenticated user. For `RetrievalAugmentationAdvisor`, give the `VectorStoreDocumentRetriever` a `Supplier<Filter.Expression>` that reads the current user. Never let the prompt or the model choose the filter.

**Q: What happens when no document passes the threshold?**
With `RetrievalAugmentationAdvisor`'s default `ContextualQueryAugmenter`, the model is told the query is outside its knowledge base and to say so politely. That is the safe default for a support bot. Allowing empty context makes it answer from general knowledge, which may be right for a general assistant.

**Q: How do you show sources to the user?**
Read the documents from the response's advisor context (`DOCUMENT_CONTEXT`), and show their `source` metadata. Ask the model to cite by source id, then check that each cited id was in the context (step 10).

## Intermediate questions

**Q: A user asks "and how long does that take?" and retrieval returns nonsense. Fix it.**
The follow-up has no meaning alone. Add `CompressionQueryTransformer`, which uses the conversation history to rewrite it as a standalone query ("How long does a duplicate-payment refund take?") before retrieval. It needs the history in the request, so memory must be in place.

**Q: When does `MultiQueryExpander` help, and what does it cost?**
It helps when users word things differently from the documents: several variants raise recall. Each variant is another search, and the expansion itself is a model call. Join and deduplicate the results, and measure recall@k and latency before keeping it.

**Q: Re-ranking or a better embedding model?**
Measure first. If recall@50 is high but recall@5 is low, the right chunk is found but ranked too low: re-rank (step 5). If recall@50 is low, retrieval misses it entirely: improve chunking, add hybrid search, or try another embedding model.

## Final-round questions

**Q: Design RAG over 50,000 internal documents with per-team permissions.**
Ingestion (step 3) writes team and visibility metadata from the source system's access lists, and re-syncs them when permissions change. At query time, a filter built from the user's groups. `RetrievalAugmentationAdvisor` with compression for follow-ups, top 30 candidates, a re-ranker down to 5, and citations checked against the context. A golden set per team and dashboards for recall, faithfulness, latency and cost.

**Q: When would you choose agentic RAG over a fixed pipeline?**
When questions need several lookups or tools (compare two policies, then check an order), or when the right source varies. Keep a fixed pipeline when questions are single-hop and latency or cost budgets are tight: it is cheaper, faster and easier to evaluate. Agentic RAG needs tool-call limits, traces of every step, and an evaluation of the trajectory, not just the answer.

**Q: Answers cite the right document but still contain wrong numbers. Where do you look?**
Generation, not retrieval. Check that the numbers are in the chunk (not cut off by the splitter), that the prompt tells the model to answer only from the context, and measure faithfulness (step 6). Lower the temperature, quote the chunk in the answer, or extract numbers with structured output and fill a template.

## Worked example

`RetrievalAugmentationAdvisor` over a `SimpleVectorStore`, with a chat model that prints the prompt it receives. It reuses `ConceptEmbeddingModel` from step 3, unchanged, at `src/main/java/com/example/docs/ConceptEmbeddingModel.java`. The project is a Spring Boot 4.2 scaffold plus `spring-ai-rag` 2.1.0, `spring-boot-starter-test`, and a `logback-test.xml` that sets the root log level to `WARN`.

Save as `src/test/java/com/example/docs/RagAdvisorTest.java`:

```java
package com.example.docs;

import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Test;
import org.springframework.ai.chat.client.ChatClient;
import org.springframework.ai.chat.client.ChatClientResponse;
import org.springframework.ai.chat.messages.AssistantMessage;
import org.springframework.ai.chat.model.ChatModel;
import org.springframework.ai.chat.model.ChatResponse;
import org.springframework.ai.chat.model.Generation;
import org.springframework.ai.chat.prompt.Prompt;
import org.springframework.ai.document.Document;
import org.springframework.ai.rag.advisor.RetrievalAugmentationAdvisor;
import org.springframework.ai.rag.retrieval.search.VectorStoreDocumentRetriever;
import org.springframework.ai.vectorstore.SimpleVectorStore;
import org.springframework.ai.vectorstore.VectorStore;

class RagAdvisorTest {

    /** Prints the user message the model would receive, then answers. */
    static class EchoChatModel implements ChatModel {
        @Override
        public ChatResponse call(Prompt prompt) {
            System.out.println("--- prompt sent to the model ---");
            System.out.println(prompt.getUserMessage().getText().strip());
            return new ChatResponse(List.of(new Generation(new AssistantMessage("(model answer)"))));
        }
    }

    @Test
    void retrievesThenAugments() {
        VectorStore store = SimpleVectorStore.builder(new ConceptEmbeddingModel()).build();
        store.add(List.of(
                new Document("We refund a duplicate payment within five working days.", Map.of("source", "billing.md")),
                new Document("Login links expire after fifteen minutes.", Map.of("source", "accounts.md"))));

        var rag = RetrievalAugmentationAdvisor.builder()
                .documentRetriever(VectorStoreDocumentRetriever.builder()
                        .vectorStore(store)
                        .similarityThreshold(0.75)
                        .topK(3)
                        .build())
                .build();
        ChatClient chat = ChatClient.builder(new EchoChatModel()).defaultAdvisors(rag).build();

        for (String question : List.of("I was charged twice, when is my refund?", "What is the capital of Denmark?")) {
            ChatClientResponse response = chat.prompt().user(question).call().chatClientResponse();
            List<Document> used = (List<Document>) response.context().get(RetrievalAugmentationAdvisor.DOCUMENT_CONTEXT);
            System.out.println("--- documents in context: " + used.size());
        }
    }
}
```

Run `mvn -q test`. Expected output:

```text
--- prompt sent to the model ---
Context information is below.

---------------------
We refund a duplicate payment within five working days.
---------------------

Given the context information and no prior knowledge, answer the query.

Follow these rules:

1. If the answer is not in the context, just say that you don't know.
2. Avoid statements like "Based on the context..." or "The provided information...".

Query: I was charged twice, when is my refund?

Answer:
--- documents in context: 1
--- prompt sent to the model ---
The user query is outside your knowledge base.
Politely inform the user that you can't answer it.
--- documents in context: 0
```

The first question retrieved only the refund chunk; the login chunk scored below 0.75. The second question retrieved nothing, so the augmenter replaced it with the refusal instruction and the model never saw "Denmark".

## Practise it

**Practice:** Add `.queryAugmenter(ContextualQueryAugmenter.builder().allowEmptyContext(true).build())` and run the test again. What does the model receive for the second question now? Write two sentences on which behaviour you would ship for a customer-support bot, and why.

## References
- [Spring AI: Retrieval augmented generation](https://docs.spring.io/spring-ai/reference/api/retrieval-augmented-generation.html)
- [Gao and others: Modular RAG (arXiv 2407.21059)](https://arxiv.org/abs/2407.21059)
- [Lewis and others: Retrieval-augmented generation for knowledge-intensive NLP tasks (arXiv 2005.11401)](https://arxiv.org/abs/2005.11401)
- [Spring AI: Tool calling](https://docs.spring.io/spring-ai/reference/api/tools.html)
