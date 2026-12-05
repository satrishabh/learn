**Baseline:** Java 21, standard library only, for the worked example; Spring AI 2.1.0 for the structured-output and decision-model notes. **Prerequisites:** step 2 of this topic. The Machine Learning topic ("Evaluation and overfitting") covers splits and metrics in Python.

## Four ways to classify text in a Java service

| Approach | Strengths | Weaknesses |
|---|---|---|
| Zero-shot LLM: labels and definitions in the prompt | No training data; labels change by editing text | Per-call cost and latency; output must be validated |
| Few-shot LLM: plus a few labelled examples | Fixes ambiguous boundaries cheaply | Longer prompts; example choice matters |
| Embeddings plus k-NN or logistic regression | Cheap per item; probabilities; retrains in seconds | Needs hundreds of labelled examples |
| Classic text model: TF-IDF or word counts with naive Bayes or logistic regression | Very cheap, fast, explainable | Misses meaning beyond words; needs labelled data |

**Spring AI options.** With `ChatClient`, return a record whose field is an enum (`.entity(Triage.class)`, as in step 2), and add `validateSchema()` so an invalid label triggers a corrected retry. Spring AI 2.1 also adds **decision models**: a `DecisionModel` answers a `ChoiceQuestion` (one of named options), a `YesNoQuestion` or a `ScoreQuestion`, and reports a probability per outcome when the provider supplies one. The reference describes them as usually faster and cheaper than asking a chat model, and warns that probabilities are not comparable across models or wordings, and that a `ChoiceAnswer` always names an option even when none fits. A provider can also refuse one question and answer the others: check `response.isRefused(name)` before `getChoice(name)`, which throws `IllegalStateException` for a refused question.

## Evaluate it like any classifier

An LLM classifier is still a classifier. Hold out a labelled test set and compute:

- the **confusion matrix**: rows are the true labels, columns the predictions;
- per class, **precision** = TP / (TP + FP) and **recall** = TP / (TP + FN), and **F1**, their harmonic mean;
- **macro-F1** (the plain average over classes), which treats a rare class as important as a common one. Accuracy hides a failing rare class.

Decide which error is worse. Missing a "security incident" ticket is usually worse than a false alarm, so trade precision for recall there.

## When not to use an LLM

- **High volume, tight latency:** millions of items a day at a few milliseconds each. A classic model runs in-process for a tiny fraction of the cost.
- **Stable labels with plenty of labelled data:** a trained model can match or beat zero-shot prompting on a narrow task. Measure it.
- **Audited decisions:** a linear model's weights are easier to explain and reproduce than a prompt.
- **Deterministic rules exist:** an IBAN, an order number or a keyword list doesn't need a model.

A common hybrid: an LLM labels a first dataset (reviewed by people), a small model is trained on it, and only low-confidence cases go to the LLM or a human.

## Starter questions

**Q: What is zero-shot classification with an LLM?**
Asking the model to pick a label from the names and definitions in the prompt, with no task-specific training. Quick to build and change, but every prediction is a model call whose output must be validated.

**Q: What are precision and recall?**
Precision: of the items predicted as a class, the share that really are. Recall: of the items that really are the class, the share found. A spam filter with high precision rarely blocks good mail; with high recall it misses little spam.

**Q: What is a confusion matrix?**
A table of counts with true labels as rows and predicted labels as columns. The diagonal holds correct predictions; each off-diagonal cell names a specific confusion, such as billing tickets predicted as technical.

## Beginner questions

**Q: How do you make an LLM return exactly one of your labels in Spring AI?**
Return a record with an enum field through `.entity(...)`, which puts the allowed values into the JSON Schema. Add `useProviderStructuredOutput()` where the provider supports it, `validateSchema()` for retries, and a safe fallback (for example `OTHER`, flagged for review) when parsing still fails. Or use a decision model with a `ChoiceQuestion`.

**Q: Why report macro-F1 rather than accuracy?**
With 90% of tickets in one class, predicting that class every time scores 90% accuracy and is useless. Macro-F1 averages F1 over classes equally, so a class the model never gets right pulls the score down.

**Q: How many examples do you put in a few-shot prompt?**
Few: one or two per label, chosen from real errors at the confusing boundaries. Version them with the prompt and measure each addition; every example adds tokens to every call.

## Intermediate questions

**Q: Embeddings plus logistic regression, or an LLM call per item?**
Embeddings plus logistic regression with a few hundred labelled examples per class, high volume and stable labels: one embedding and a dot product per item, with probabilities. An LLM when labels change often, data is scarce, or the decision needs reading comprehension (sarcasm, multi-intent tickets). Compare both on one test set, reporting cost per thousand items next to macro-F1.

**Q: How do you get a confidence score from an LLM classifier?**
Not from a number the model writes in its text. Use provider-reported probabilities (decision models expose them when available), agreement across several samples, or a classic model's probabilities. Tune a threshold on held-out data and route anything below it to review.

**Q: Your classifier is 95% accurate but the security team is unhappy. Why?**
Accuracy hides per-class failure. Look at recall for the rare "security" class in the confusion matrix. Fix it with more examples of that class, a lower threshold for it, a rule for obvious keywords, and a metric (recall at fixed precision) that the security team agrees with.

## Final-round questions

**Q: Design ticket routing for 2 million tickets a day, with 40 queues that change quarterly.**
Tier it. A small model (embeddings plus logistic regression) handles the bulk in-process. Below a confidence threshold, an LLM with label definitions and examples decides; below that, a human, whose decisions become training data. Retrain monthly, keep a held-out set per quarter, and track macro-F1, per-queue recall and cost per thousand tickets per tier.

**Q: A product manager wants "AI classification" for invoices with a fixed field telling you the type. What do you say?**
Use the field. A model adds cost, latency and error to a problem a rule solves exactly.

**Q: How would you detect that your classifier has drifted?**
Compare the distribution of predicted labels and confidences with a reference window, and label a weekly sample by hand to track precision and recall. New products show up first as low-confidence or "other" predictions.

## Worked example

A multinomial naive Bayes classifier (a classic text baseline), evaluated with a confusion matrix and per-class metrics, plus a parser that maps an LLM's free-text label to the enum and never throws. Save as `TicketClassifier.java`.

```java
import java.util.*;

public class TicketClassifier {

    enum Label { BILLING, TECHNICAL, ACCOUNT }

    record Example(String text, Label label) {}

    static List<String> words(String text) {
        return Arrays.stream(text.toLowerCase().split("[^a-z]+")).filter(w -> w.length() > 2).toList();
    }

    /** Multinomial naive Bayes with Laplace (add-one) smoothing: a strong, cheap text baseline. */
    static class NaiveBayes {
        final Map<Label, Map<String, Integer>> counts = new EnumMap<>(Label.class);
        final Map<Label, Integer> totals = new EnumMap<>(Label.class), docs = new EnumMap<>(Label.class);
        final Set<String> vocabulary = new HashSet<>();
        int n;

        void fit(List<Example> data) {
            for (Example e : data) {
                n++;
                docs.merge(e.label(), 1, Integer::sum);
                for (String w : words(e.text())) {
                    counts.computeIfAbsent(e.label(), l -> new HashMap<>()).merge(w, 1, Integer::sum);
                    totals.merge(e.label(), 1, Integer::sum);
                    vocabulary.add(w);
                }
            }
        }

        Label predict(String text) {
            Label best = null;
            double bestLog = Double.NEGATIVE_INFINITY;
            for (Label l : Label.values()) {
                double log = Math.log((double) docs.getOrDefault(l, 0) / n);       // prior
                for (String w : words(text)) {
                    int c = counts.getOrDefault(l, Map.of()).getOrDefault(w, 0);
                    log += Math.log((c + 1.0) / (totals.getOrDefault(l, 0) + vocabulary.size()));
                }
                if (log > bestLog) { bestLog = log; best = l; }
            }
            return best;
        }
    }

    /** Maps a model's free-text reply to the enum, and never throws: unknown replies need a human. */
    static Optional<Label> parseModelLabel(String reply) {
        String cleaned = reply.strip().replaceAll("[^A-Za-z]", "").toUpperCase();
        return Arrays.stream(Label.values()).filter(l -> l.name().equals(cleaned)).findFirst();
    }

    public static void main(String[] args) {
        List<Example> train = List.of(
                new Example("I was charged twice for my subscription", Label.BILLING),
                new Example("Please refund the duplicate payment", Label.BILLING),
                new Example("My invoice shows the wrong amount", Label.BILLING),
                new Example("Card payment declined but money taken", Label.BILLING),
                new Example("How do I get a refund for the course", Label.BILLING),
                new Example("The video player crashes on Android", Label.TECHNICAL),
                new Example("Code runner shows a timeout error", Label.TECHNICAL),
                new Example("Page fails to load with a server error", Label.TECHNICAL),
                new Example("The quiz button does nothing when clicked", Label.TECHNICAL),
                new Example("App crashes after the latest update", Label.TECHNICAL),
                new Example("I cannot reset my password", Label.ACCOUNT),
                new Example("Change the email address on my account", Label.ACCOUNT),
                new Example("Sign in link expired before I clicked it", Label.ACCOUNT),
                new Example("Delete my account and personal data", Label.ACCOUNT),
                new Example("Two factor code never arrives for sign in", Label.ACCOUNT));

        List<Example> test = List.of(
                new Example("Refund my payment please, I was charged twice", Label.BILLING),
                new Example("Wrong amount taken from my card", Label.BILLING),
                new Example("Invoice for my company with VAT number", Label.BILLING),
                new Example("Video crashes with an error on iPhone", Label.TECHNICAL),
                new Example("Server error when I submit the quiz", Label.TECHNICAL),
                new Example("My password reset email never arrives", Label.ACCOUNT),
                new Example("Cannot sign in after changing my email", Label.ACCOUNT),
                new Example("The app charged my card after an error", Label.TECHNICAL),
                new Example("Error page when I update my card details", Label.BILLING),
                new Example("I was charged twice and now cannot sign in", Label.ACCOUNT));

        NaiveBayes model = new NaiveBayes();
        model.fit(train);

        int k = Label.values().length;
        int[][] confusion = new int[k][k];                 // rows: actual, columns: predicted
        for (Example e : test) confusion[e.label().ordinal()][model.predict(e.text()).ordinal()]++;

        System.out.println("actual / predicted  BILLING TECHNICAL ACCOUNT");
        for (Label actual : Label.values()) {
            int[] row = confusion[actual.ordinal()];
            System.out.printf("%-19s %7d %9d %7d%n", actual, row[0], row[1], row[2]);
        }

        double macroF1 = 0;
        int correct = 0;
        for (Label l : Label.values()) {
            int i = l.ordinal(), tp = confusion[i][i], predicted = 0, actual = 0;
            for (int j = 0; j < k; j++) { predicted += confusion[j][i]; actual += confusion[i][j]; }
            double p = predicted == 0 ? 0 : (double) tp / predicted;
            double r = actual == 0 ? 0 : (double) tp / actual;
            double f1 = p + r == 0 ? 0 : 2 * p * r / (p + r);
            macroF1 += f1 / k;
            correct += tp;
            System.out.printf("%-9s precision=%.2f recall=%.2f f1=%.2f%n", l, p, r, f1);
        }
        System.out.printf("accuracy=%.2f macro-f1=%.2f%n", (double) correct / test.size(), macroF1);

        for (String reply : List.of("Billing.", " technical ", "Probably ACCOUNT, maybe BILLING")) {
            System.out.println("model said '" + reply + "' -> " + parseModelLabel(reply).map(Label::name).orElse("needs review"));
        }
    }
}
```

Run `java TicketClassifier.java`. Expected output:

```text
actual / predicted  BILLING TECHNICAL ACCOUNT
BILLING                   3         1       0
TECHNICAL                 0         3       0
ACCOUNT                   0         0       3
BILLING   precision=1.00 recall=0.75 f1=0.86
TECHNICAL precision=0.75 recall=1.00 f1=0.86
ACCOUNT   precision=1.00 recall=1.00 f1=1.00
accuracy=0.90 macro-f1=0.90
model said 'Billing.' -> BILLING
model said ' technical ' -> TECHNICAL
model said 'Probably ACCOUNT, maybe BILLING' -> needs review
```

The one error, "Error page when I update my card details", went to TECHNICAL because of "error" and "page". That one cell lowers BILLING's recall and TECHNICAL's precision together. The parser accepts harmless variations and sends a hedged answer to review.

## Practise it

**Practice:** Add three training examples about card updates and re-run. Did the error go away, and did anything else change? Then list the numbers you would report to compare this baseline with an LLM classifier on the same test set.

## References
- [Spring AI: Structured output](https://docs.spring.io/spring-ai/reference/api/structured-output.html)
- [Spring AI: Decision models](https://docs.spring.io/spring-ai/reference/api/decision.html)
- [Google Machine Learning Crash Course: accuracy, precision and recall](https://developers.google.com/machine-learning/crash-course/classification/accuracy-precision-recall)
