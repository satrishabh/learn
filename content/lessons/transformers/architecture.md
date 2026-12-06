**Baseline:** Python 3.15, NumPy 2.5. **Prerequisites:** "Self-attention explained" in this topic.

## What you will learn
How the three transformer families differ, and why transformers need position information.

## Inside a transformer block
Embeddings pass through a stack of identical blocks, each with **self-attention** and a per-token **feed-forward network**, wrapped in residual connections and layer normalization. The deep dive "Build a mini transformer block from scratch" writes one.

## Three families
- **Encoder-only** models such as BERT use bidirectional attention: every token sees the whole input. They suit understanding tasks: classification and embeddings for search.
- **Decoder-only** models such as GPT and Llama use a causal mask, so each token sees only earlier tokens. They predict the next token and are used for text generation. Most current LLMs are decoder-only.
- **Encoder-decoder** models such as T5 encode the input, then decode output through **cross-attention**. They suit translation and summarization.

Need a label or a vector? Use an encoder. Need open-ended text? Use a decoder.

## Why positions must be added
Nothing in the attention formula depends on where a token sits. Reorder the tokens and attention just reorders its outputs: in "dog bites man" and "man bites dog", each word gets exactly the same output vector. Attention on its own ignores word order.

Positional encodings inject where each token sits. The original transformer added fixed **sinusoidal** vectors; BERT and GPT-2 learned one vector per position. **RoPE**, used by Llama and many recent models, rotates each query and key by an angle that depends on its position, so attention scores reflect relative distance.

## Worked example
```python
import numpy as np

rng = np.random.default_rng(1)
d = 8
emb = {w: rng.normal(size=d) for w in ["dog", "bites", "man"]}
Wq, Wk, Wv = (rng.normal(size=(d, d)) / np.sqrt(d) for _ in range(3))

def attend(X):
    s = (X @ Wq) @ (X @ Wk).T / np.sqrt(d)
    w = np.exp(s - s.max(axis=1, keepdims=True))
    return (w / w.sum(axis=1, keepdims=True)) @ (X @ Wv)

pos = np.arange(3)[:, None] / 10000 ** (np.arange(0, d, 2) / d)
pe = np.zeros((3, d))
pe[:, 0::2], pe[:, 1::2] = np.sin(pos), np.cos(pos)   # sinusoidal encoding

a = np.stack([emb[w] for w in "dog bites man".split()])
b = np.stack([emb[w] for w in "man bites dog".split()])
print(np.allclose(attend(a).mean(axis=0), attend(b).mean(axis=0)))
print(np.allclose(attend(a + pe).mean(axis=0), attend(b + pe).mean(axis=0)))
```

Expected output:

```text
True
False
```

You should see `True`, then `False`: only positional encodings tell the sentences apart.

## Practice and self-review
1. Compare `attend(a)[0]` with `attend(b)[2]`. Why are they equal?
2. Pick a family for: sentiment classification, a chat assistant, English-to-German translation.
3. Explain why a decoder-only model needs a causal mask during training but an encoder does not.

## References
- [Hugging Face Transformers documentation](https://huggingface.co/docs/transformers/index)
- [Attention Is All You Need (original paper)](https://arxiv.org/abs/1706.03762)
- [RoFormer: Enhanced Transformer with Rotary Position Embedding (the RoPE paper)](https://arxiv.org/abs/2104.09864)
