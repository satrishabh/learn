**Baseline:** Python 3.15, PyTorch 2.15, Transformers 5.26. **Prerequisites:** "Encoder, decoder and positional encoding" in this topic, and `pip install transformers torch`.

## What you will learn
How to run a pretrained model in a few lines with `pipeline`, what happens underneath, and how to choose models from the Hugging Face Hub.

## Pipelines: a pretrained model wrapped for a task
`pipeline("sentiment-analysis")` gives you a ready-to-use classifier built from a pretrained model. On first use it downloads the weights and tokenizer from the Hub and caches them, by default under `~/.cache/huggingface`. Call it on a sentence and you get a label and a score. Other tasks include `"text-generation"` and `"zero-shot-classification"`. Current Transformers releases have no `"summarization"` or `"translation"` pipeline; use `"text-generation"` with a chat model instead.

Without a model name, the library picks a default and warns you. Name the model in real code, so results do not change when the default does.

## What happens underneath
1. The **tokenizer** splits text into subword tokens and maps them to IDs. BERT-style models add special tokens such as `[CLS]` and `[SEP]`.
2. The **model** turns the IDs into raw scores called **logits**, one per label.
3. **Post-processing** applies softmax and maps the top index to a label name from the model's config.

The `Auto` classes load the right tokenizer and architecture from a model name. Use them when you need control over batching or want to fine-tune.

## Finding models on the Hub
The Hugging Face Hub hosts models, datasets and demo apps, filterable by task and language. Read a model's **model card** before using it: training data, intended use, limits and licence. The companion libraries `datasets` and `tokenizers` load data and tokenize it fast.

## Worked example
```python
import torch
from transformers import AutoModelForSequenceClassification, AutoTokenizer, pipeline

model_id = "distilbert/distilbert-base-uncased-finetuned-sst-2-english"

classifier = pipeline("sentiment-analysis", model=model_id)
print(classifier(["Learning transformers step by step is great!",
                  "This error message tells me nothing."]))

tokenizer = AutoTokenizer.from_pretrained(model_id)
model = AutoModelForSequenceClassification.from_pretrained(model_id)
inputs = tokenizer("Learning transformers step by step is great!", return_tensors="pt")
print(tokenizer.convert_ids_to_tokens(inputs["input_ids"][0]))

with torch.no_grad():
    probs = model(**inputs).logits.softmax(dim=-1)[0]
print(model.config.id2label[int(probs.argmax())], round(float(probs.max()), 3))
```

Expected output:

```text
[{'label': 'POSITIVE', 'score': 0.9998500347137451}, {'label': 'NEGATIVE', 'score': 0.9996647834777832}]
['[CLS]', 'learning', 'transformers', 'step', 'by', 'step', 'is', 'great', '!', '[SEP]']
POSITIVE 1.0
```

The first print shows one dictionary per sentence, such as `{'label': 'POSITIVE', 'score': 0.99...}`, then `NEGATIVE` for the second. The token list starts with `[CLS]`, ends with `[SEP]` and is lowercase, because the model is uncased. The last line reproduces the pipeline's first answer by hand.

## Practice and self-review
1. Classify three sentences, including a sarcastic one. Where does the model fail?
2. Find a sentence it gets wrong with a score above 0.9. What does that say about trusting the score?
3. Find a zero-shot classification model on the Hub, read its card, and run it with `pipeline("zero-shot-classification", model=...)`.

## References
- [Hugging Face Transformers documentation](https://huggingface.co/docs/transformers/index)
- [Transformers: pipelines](https://huggingface.co/docs/transformers/main_classes/pipelines)
- [Hugging Face Hub documentation](https://huggingface.co/docs/hub/index)
