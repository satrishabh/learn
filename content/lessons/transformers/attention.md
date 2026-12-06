**Baseline:** Python 3.15, NumPy 2.5. **Prerequisites:** Matrix multiplication, and "CNNs and sequence models" in the Deep Learning topic.

## What you will learn
How self-attention lets tokens share information, what `softmax(QK^T / sqrt(d))` computes, and why models use several heads.

## Queries, keys and values
Each token creates a **query**, a **key** and a **value** by multiplying its embedding by three learned matrices: what it looks for, what it offers, and what it passes on.

In "the cat sat because it was tired", the query for "it" may match the key of "cat", so "it" takes much of its new representation from the value of "cat".

## The formula, piece by piece
Stack the vectors into matrices Q, K and V, one row per token.

1. `QK^T` scores every pair of tokens.
2. Divide by `sqrt(d)`, where d is the key dimension. If the query and key entries have mean 0 and variance 1, their
   dot product has variance d, so its typical size grows like `sqrt(d)`. Unscaled, large scores saturate the
   softmax and its gradients become tiny.
3. `softmax` turns each row into weights that are positive and sum to 1.
4. Multiply by V. The weights are used to mix the values, so each output is a weighted average of all value vectors.

All rows are computed at once, so every token can look at every other token in parallel, unlike an RNN. The cost: the score table grows with the square of the sequence length.

GPT-style models add a **causal mask**, setting scores for future tokens to minus infinity.

## Several attention heads at once
**Multi-head attention** runs several attention operations side by side, each with its own projections. This lets the model learn different relationships, such as pronoun links in one head and word order in another. Head outputs are concatenated and projected back.

## Worked example
```python
import numpy as np

rng = np.random.default_rng(0)
T, d = 3, 4                                   # tokens, dimensions
X = rng.normal(size=(T, d))                   # token embeddings
Wq, Wk, Wv = (rng.normal(size=(d, d)) for _ in range(3))

Q, K, V = X @ Wq, X @ Wk, X @ Wv              # one query, key, value per token
scores = Q @ K.T / np.sqrt(d)                 # every query vs every key
weights = np.exp(scores - scores.max(axis=1, keepdims=True))
weights /= weights.sum(axis=1, keepdims=True) # softmax over each row
out = weights @ V                             # mix the values

print(weights.round(2))
print(out.shape)
```

Expected output:

```text
[[0.38 0.3  0.32]
 [0.32 0.21 0.47]
 [0.05 0.01 0.94]]
(3, 4)
```

The weight matrix's first row is `[0.38 0.3 0.32]` and its last is `[0.05 0.01 0.94]`, so the third token mostly attends to itself. Rows sum to 1; `out` has shape `(3, 4)`.

## Practice and self-review
1. Multiply `scores` by 10 before the softmax. What happens to the weights, and how does that explain `sqrt(d)`?
2. Add a causal mask with `scores[np.triu_indices(T, 1)] = -np.inf`. Check that the first token attends only to itself.

## References
- [PyTorch: scaled_dot_product_attention](https://pytorch.org/docs/stable/generated/torch.nn.functional.scaled_dot_product_attention.html)
- [Attention Is All You Need (original paper)](https://arxiv.org/abs/1706.03762)
