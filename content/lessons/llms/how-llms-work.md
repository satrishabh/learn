**Baseline:** Python 3.15 and NumPy 2.5 for the worked example; Transformers 5.25 for the tokenizer exercise. **Prerequisites:** "Encoder, decoder and positional encoding" in the Transformers topic.

## What you will learn
How a large language model (LLM) is trained and generates text, and four key terms: tokens, context window, temperature and hallucination.

## Training in two phases
LLMs are decoder-only transformers trained to predict the next token. In **pre-training** the model reads huge corpora of text and code, and doing that task well forces it to absorb grammar, facts and patterns of reasoning.

A pre-trained model continues text; it does not reliably follow requests. **Instruction tuning** fine-tunes it on example prompts with good responses. **RLHF** (reinforcement learning from human feedback) then rewards the answers people prefer. Together they teach the model to follow requests.

Families include GPT, Claude, Gemini, Llama, Mistral and Qwen. Model names and versions change often, so check the provider's documentation for current ones.

## Tokens and the context window
A **tokenizer** splits text into **tokens**, usually subword pieces. A common word is often one token; a rare word or code identifier may be several. Price, speed and limits are all counted in tokens.

The **context window** is the most tokens the model can attend to in one request: instructions, conversation, included documents and the output. The model keeps no memory between calls, so anything it should know must be in the context.

## Generation, temperature and hallucination
Generation is a loop: score every vocabulary token (the logits), turn the scores into probabilities, pick one token, append it, repeat until a stop token or length limit.

**Temperature** divides the logits before the softmax. Low temperature favours the likeliest tokens, which suits extraction and code. Higher temperature gives more varied output.

A **hallucination** is fluent, confident output that is false. The model learned to produce plausible text, not to check facts. Grounding answers in supplied documents and validating output reduce it.

## Worked example
```python
import numpy as np

vocab = ["Paris", "Lyon", "a", "the", "pizza"]
logits = np.array([6.0, 3.5, 2.0, 1.5, -1.0])  # after "The capital of France is"

def next_token_probs(logits, temperature):
    z = logits / temperature
    p = np.exp(z - z.max())
    return p / p.sum()

for t in (0.2, 1.0, 2.0):
    print(t, next_token_probs(logits, t).round(3))

rng = np.random.default_rng(0)
p = next_token_probs(logits, 2.0)
print([vocab[i] for i in rng.choice(len(vocab), size=8, p=p)])
```

Expected output:

```text
0.2 [1. 0. 0. 0. 0.]
1.0 [0.899 0.074 0.016 0.01  0.001]
2.0 [0.642 0.184 0.087 0.068 0.019]
['Paris', 'Paris', 'Paris', 'Paris', 'Lyon', 'a', 'Paris', 'Lyon']
```

At 0.2, "Paris" gets almost all the probability; at 1.0 about 0.90; at 2.0 about 0.64. Samples at 2.0 are mostly, not always, "Paris".

## Practice and self-review
1. Try temperature 0.01. Why do many APIs treat temperature 0 as "pick the top token"?
2. With `AutoTokenizer.from_pretrained("openai-community/gpt2")`, count tokens for an English sentence and a JSON object of similar length.
3. Using pre-training and context window, explain why a model may be wrong about a recent event.

## References
- [Transformers: generation with LLMs](https://huggingface.co/docs/transformers/llm_tutorial)
- [Transformers: generation strategies](https://huggingface.co/docs/transformers/generation_strategies)
