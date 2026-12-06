**Baseline:** Java 21, standard library only, for the worked example; Spring AI 2.1.0 evaluator API. **Prerequisites:** steps 4 and 5 of this topic. The LLMs topic ("LLMOps: evaluation, serving and cost") covers golden sets and CI gates in general; this lesson is the RAG-specific, Java version.

## Evaluate the two halves separately

A RAG answer fails because retrieval missed the chunk, or because generation ignored or distorted it. One quality score can't tell which, so measure each half.

**Retrieval metrics** need, for each question, the ids of the chunks that answer it (the *relevant set*):

| Metric | Formula | Question it answers |
|---|---|---|
| recall@k | relevant chunks in the top k / all relevant chunks | Did we find what was needed? |
| precision@k | relevant chunks in the top k / k | How much of the prompt is noise? |
| MRR | mean over questions of 1 / rank of the first relevant chunk | How high is the first good chunk? |
| nDCG@k | DCG / ideal DCG, with DCG = sum of rel / log2(rank + 1) | Are the good chunks near the top? |

**Generation metrics** judge the answer:

- **Faithfulness (groundedness):** the share of the answer's claims that the retrieved context supports. Low faithfulness means hallucination, even when the answer happens to be true.
- **Answer relevancy:** does the answer address the question asked?
- **Context precision and recall:** was the context focused, and did it hold everything the reference answer needs?

The RAGAS paper (Es and others, 2023) popularised reference-free versions computed with an LLM. Use a judge for faithfulness and relevancy, and code wherever a check can be deterministic (facts present, valid citations, refusals).

## LLM-as-a-judge, and its biases

A judge model grades an answer against a rubric. It is cheap and scales, but it is a model, with known biases. Zheng and others (2023) describe:
- **position bias:** in pairwise comparison, preferring the answer in a particular position;
- **verbosity bias:** preferring longer answers;
- **self-enhancement bias:** preferring answers from its own model family.

Mitigations: a rubric with a small integer scale and examples; temperature 0; pairwise comparisons run twice with the order swapped; a judge from another model family; and, above all, measured agreement with human labels before you trust it. Spring AI's LLM-as-a-judge guide uses a 1-to-4 scale and "a separate ChatClient for evaluation to avoid narcissistic bias".

## Spring AI's evaluators

```java
@FunctionalInterface
public interface Evaluator {
    EvaluationResponse evaluate(EvaluationRequest evaluationRequest);
}
// new EvaluationRequest(userText, List<Document> context, responseContent)
// EvaluationResponse: isPass(), getScore(), getFeedback(), getMetadata()
```

- **`RelevancyEvaluator`** (`new RelevancyEvaluator(ChatClient.Builder)` or its builder) asks a model whether the response is in line with the query and the context, and expects YES or NO.
- **`FactCheckingEvaluator`** checks whether a claim is supported by a document. `FactCheckingEvaluator.builder(chatClientBuilder)` uses your model; `FactCheckingEvaluator.forBespokeMinicheck(chatClientBuilder)` is set up for Bespoke's small fact-checking model, which runs through Ollama.

The context comes from `RetrievalAugmentationAdvisor.DOCUMENT_CONTEXT`. The guide's `SelfRefineEvaluationAdvisor`, which judges and retries with feedback, is a class you write, not a library class.

Run the evaluation **offline** on every change to prompts, chunking, models or retrieval (the worked example is such a harness), and **online** through user feedback, sampled human review and judged production traces. Every new failure becomes a golden case.

## Starter questions

**Q: What is recall@k?**
The fraction of the relevant chunks that appear in the top k results. Recall@5 = 0.5 means half of what was needed reached the prompt. For RAG it is usually the first retrieval metric to watch: the model can't use a chunk it never saw.

**Q: What is faithfulness?**
The share of the answer's statements that the retrieved context supports. An unfaithful answer may still be correct by luck, but it came from the model's memory, not your documents, so you can't rely on it.

**Q: What is LLM-as-a-judge?**
Using a model to grade outputs against a rubric, for qualities code can't check: relevance, faithfulness, tone. It needs calibration against human judgements and protection against its biases.

## Beginner questions

**Q: How do you build a golden set?**
From real questions and known failures. For each: the question, the ids of the chunks that answer it, must-have facts, and whether it should be refused. Include paraphrases, follow-ups and out-of-scope questions. Version it with the code.

**Q: What is the difference between MRR and nDCG?**
MRR looks only at the first relevant result: 1 if it is first, 0.5 if second. nDCG credits every relevant result, discounted by log2 of its position, and normalises by the best possible order. Use MRR when one good chunk suffices; nDCG when several are needed.

**Q: How do you use Spring AI's `RelevancyEvaluator` in a test?**
Run the RAG call, build `new EvaluationRequest(question, documentsFromContext, answerText)`, call `evaluate`, and assert `isPass()`. It needs a real judge model, so it belongs in an evaluation suite run on a schedule or before release, not in every unit-test build.

## Intermediate questions

**Q: Recall@5 is 0.9 but users say answers are wrong. Where do you look?**
At generation. Measure faithfulness and correctness: the model may ignore the context or misread a table. Check precision@5 too: four noisy chunks can mislead it. The fixes are in the prompt, chunk boundaries and model choice.

**Q: How do you know your LLM judge is trustworthy?**
Label 100 to 200 answers by hand, run the judge on them, and measure agreement (for example with Cohen's kappa). Read the disagreements to refine the rubric. Re-check whenever you change the judge model or its prompt.

**Q: Why can't you just compare answers to reference answers with string matching?**
Correct answers vary in wording. Exact match fails on paraphrases, and word overlap rewards answers that copy the reference's phrasing while saying something wrong. Check must-have facts by code, and use a judge for the rest.

## Final-round questions

**Q: Design the evaluation pipeline for a RAG product shipping weekly.**
A versioned golden set: a fast subset on every pull request, the full set nightly. Retrieval metrics by code; faithfulness and relevancy by a calibrated judge from another model family; code checks for citations and refusals. Results stored per prompt, model and index version, with gates on regressions per category. Online: feedback, weekly human review of a sample, and every failure added to the set.

**Q: The judge says version B is better, but users prefer A. What happened?**
The judge measures something users don't value, or is biased (B may be longer, or from the judge's own model family). Check agreement with human labels on these exact outputs, look for verbosity and position effects, and revise the rubric. Production signals win; fix the offline metric so it predicts them.

**Q: How do you evaluate an agentic RAG system?**
Score the answer and the trajectory: the right tools, sensible arguments, few steps, within budget? Keep traces of every step, and test failure paths: a tool error, an empty search, a prompt injection in retrieved text.

## Worked example

An offline harness: retrieval metrics computed exactly, a stand-in judge for faithfulness, and a release gate. In a real suite, the `runs` come from calling your RAG service, and the judge is a model or `FactCheckingEvaluator`. Save as `RagEval.java`.

```java
import java.util.*;

public class RagEval {

    /** One golden case: the question, the chunk ids that answer it, and the facts a correct answer states. */
    record Case(String question, Set<String> relevant, List<String> mustSay) {}

    /** What the RAG system did: the ranked chunks it retrieved and the answer it generated. */
    record Run(List<String> retrieved, String answer) {}

    static double recallAtK(List<String> ranked, Set<String> relevant, int k) {
        long hits = ranked.stream().limit(k).filter(relevant::contains).count();
        return (double) hits / relevant.size();
    }

    static double precisionAtK(List<String> ranked, Set<String> relevant, int k) {
        long hits = ranked.stream().limit(k).filter(relevant::contains).count();
        return (double) hits / k;
    }

    static double reciprocalRank(List<String> ranked, Set<String> relevant) {
        for (int i = 0; i < ranked.size(); i++) if (relevant.contains(ranked.get(i))) return 1.0 / (i + 1);
        return 0;
    }

    /** Binary-relevance nDCG@k: DCG = sum of rel / log2(rank + 1), divided by the best possible DCG. */
    static double ndcgAtK(List<String> ranked, Set<String> relevant, int k) {
        double dcg = 0, ideal = 0;
        for (int i = 0; i < Math.min(k, ranked.size()); i++) {
            if (relevant.contains(ranked.get(i))) dcg += 1 / log2(i + 2);
        }
        for (int i = 0; i < Math.min(k, relevant.size()); i++) ideal += 1 / log2(i + 2);
        return dcg / ideal;
    }

    static double log2(double x) { return Math.log(x) / Math.log(2); }

    /** A stand-in judge. In production this is an LLM call with a rubric, or Spring AI's FactCheckingEvaluator. */
    interface Judge { boolean supported(String claim, String context); }

    public static void main(String[] args) {
        Map<String, String> chunks = Map.of(
                "billing#1", "Duplicate payments are refunded within five working days.",
                "billing#2", "Refunds go back to the original card.",
                "accounts#1", "Sign-in links expire after fifteen minutes.",
                "certs#1", "Certificates are issued when every lesson in a topic is complete.");

        List<Case> golden = List.of(
                new Case("When will my duplicate payment be refunded?", Set.of("billing#1", "billing#2"), List.of("five working days", "original card")),
                new Case("How long does a sign-in link last?", Set.of("accounts#1"), List.of("fifteen minutes")),
                new Case("When do I get a certificate?", Set.of("certs#1"), List.of("every lesson")));

        List<Run> runs = List.of(
                new Run(List.of("billing#1", "accounts#1", "billing#2"), "Within five working days, back to your original card."),
                new Run(List.of("certs#1", "accounts#1", "billing#1"), "Sign-in links expire after fifteen minutes."),
                new Run(List.of("billing#2", "accounts#1", "billing#1"), "When you finish every lesson and pass a final exam."));

        // Toy judge: a sentence is supported if every word of five or more letters occurs in the context.
        Judge judge = (claim, context) -> Arrays.stream(claim.toLowerCase().split("[^a-z]+"))
                .filter(w -> w.length() > 4).allMatch(context.toLowerCase()::contains);

        int k = 3;
        double sumRecall = 0, sumPrecision = 0, sumRr = 0, sumNdcg = 0, sumFaithful = 0, sumCorrect = 0;
        for (int i = 0; i < golden.size(); i++) {
            Case c = golden.get(i);
            Run r = runs.get(i);
            double recall = recallAtK(r.retrieved(), c.relevant(), k);
            double precision = precisionAtK(r.retrieved(), c.relevant(), k);
            double rr = reciprocalRank(r.retrieved(), c.relevant());
            double ndcg = ndcgAtK(r.retrieved(), c.relevant(), k);

            String context = String.join(" ", r.retrieved().stream().map(chunks::get).toList());
            String[] claims = r.answer().split("(?<=[.!?]) |, | and ");
            long supported = Arrays.stream(claims).filter(cl -> judge.supported(cl, context)).count();
            double faithfulness = (double) supported / claims.length;
            boolean correct = c.mustSay().stream().allMatch(r.answer().toLowerCase()::contains);

            System.out.printf("case %d: recall@%d=%.2f precision@%d=%.2f rr=%.2f ndcg@%d=%.2f faithfulness=%.2f correct=%b%n",
                    i + 1, k, recall, k, precision, rr, k, ndcg, faithfulness, correct);
            sumRecall += recall; sumPrecision += precision; sumRr += rr; sumNdcg += ndcg;
            sumFaithful += faithfulness; sumCorrect += correct ? 1 : 0;
        }
        int n = golden.size();
        System.out.printf("mean: recall@%d=%.2f precision@%d=%.2f MRR=%.2f ndcg@%d=%.2f faithfulness=%.2f correct=%.2f%n",
                k, sumRecall / n, k, sumPrecision / n, sumRr / n, k, sumNdcg / n, sumFaithful / n, sumCorrect / n);
        boolean gate = sumRecall / n >= 0.9 && sumFaithful / n >= 0.9;
        System.out.println(gate ? "GATE PASSED" : "GATE FAILED: recall@3 and faithfulness must both be at least 0.90");
    }
}
```

Run `java RagEval.java`. Expected output:

```text
case 1: recall@3=1.00 precision@3=0.67 rr=1.00 ndcg@3=0.92 faithfulness=1.00 correct=true
case 2: recall@3=1.00 precision@3=0.33 rr=0.50 ndcg@3=0.63 faithfulness=1.00 correct=true
case 3: recall@3=0.00 precision@3=0.00 rr=0.00 ndcg@3=0.00 faithfulness=0.00 correct=true
mean: recall@3=0.67 precision@3=0.33 MRR=0.50 ndcg@3=0.52 faithfulness=0.67 correct=1.00
GATE FAILED: recall@3 and faithfulness must both be at least 0.90
```

Case 3 is the interview story: a keyword check calls the answer "correct", but retrieval missed the certificate chunk and the model invented a final exam. Only the separate retrieval and faithfulness metrics show it. In case 2, MRR and nDCG show the right chunk came second.

## Practise it

**Practice:** Put `certs#1` first in case 3's `retrieved` list and make its answer "When every lesson in the topic is complete." Predict its line before you run it. Then write a four-level rubric for judging "answer relevancy".

## References
- [Spring AI: Model evaluation](https://docs.spring.io/spring-ai/reference/api/testing.html)
- [Spring AI: LLM-as-a-Judge evaluation guide](https://docs.spring.io/spring-ai/reference/guides/llm-as-judge.html)
- [Es and others: RAGAS, automated evaluation of RAG (arXiv 2309.15217)](https://arxiv.org/abs/2309.15217)
- [Zheng and others: Judging LLM-as-a-judge with MT-Bench and Chatbot Arena (arXiv 2306.05685)](https://arxiv.org/abs/2306.05685)
