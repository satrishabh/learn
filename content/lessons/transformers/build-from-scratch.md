**Baseline:** Python 3.15, PyTorch 2.15. **Prerequisites:** "Self-attention explained" and "Encoder, decoder and positional encoding" in this topic, and the PyTorch training loop.

## What you will learn
You will write a small GPT-style, decoder-only transformer in plain PyTorch: causal multi-head attention, the
transformer block, embeddings and the language-model head. You will test it against PyTorch's own attention,
prove it can't see the future, train it on a tiny text, and generate from it.

## Shapes are the whole game
Inside the model, activations have shape `(B, T, D)`: batch, time (token position) and model width. Multi-head
attention splits `D` into `H` heads of size `D / H`, so each head sees `(B, H, T, D/H)`. The reshape is
`view(B, T, H, D/H)` then `transpose(1, 2)`. Undo it after attention and the heads are concatenated again.

Most bugs in a hand-written transformer are shape or axis bugs: a softmax over the wrong dimension, or heads mixed
up by a wrong `view`. Print shapes, and test each part against a known-good version.

## Causal attention by hand
1. One linear layer produces Q, K and V together, then `split` separates them.
2. Scores: `q @ k.transpose(-2, -1) / sqrt(head_dim)`, shape `(B, H, T, T)`.
3. **Causal mask**: set every score above the diagonal to minus infinity before the softmax. After the softmax
   those weights are exactly 0, so token t can only use tokens 0 to t. Masking with 0 instead of minus infinity is
   a classic bug: `exp(0)` is 1, so the future still leaks in.
4. Softmax over the **last** dimension, so each query's weights sum to 1. Multiply by V, merge the heads, and
   apply an output projection.

`F.scaled_dot_product_attention(q, k, v, is_causal=True)` does steps 2 to 4 in one fused, memory-efficient call.
Use it in real code; write it by hand once to understand it.

## The block and the model
A block is attention followed by a feed-forward MLP (expand to `4 * D`, GELU, project back). Each is wrapped as
`x = x + sublayer(norm(x))`:
- The **residual** add gives gradients a direct path through deep stacks.
- **Pre-norm** (LayerNorm before each sublayer) is what GPT-2 and most later models use. The original transformer
  normalised after the residual add, which is harder to train deep.

The model adds a **token embedding** and a **position embedding**, runs the blocks, applies a final LayerNorm, and
maps each position to vocabulary **logits** with a linear head. Sharing the head's weights with the token
embedding (**weight tying**) saves parameters.

Training is next-token prediction: the targets are the inputs shifted left by one, and the loss is cross-entropy
at every position at once. A useful sanity check: with small initial weights, the first loss should be close to
`ln(vocab_size)`, the loss of a uniform guess.

## Worked example
Save as `mini_gpt.py` and run it. It needs only PyTorch and takes well under a minute on a laptop CPU.

```python
import math
import torch
from torch import nn
import torch.nn.functional as F

torch.manual_seed(0)

class CausalSelfAttention(nn.Module):
    def __init__(self, d, heads):
        super().__init__()
        assert d % heads == 0
        self.heads = heads
        self.qkv = nn.Linear(d, 3 * d)                    # one matmul makes Q, K and V
        self.proj = nn.Linear(d, d)

    def forward(self, x):
        B, T, D = x.shape
        q, k, v = self.qkv(x).split(D, dim=2)
        # (B, T, D) -> (B, heads, T, head_dim): each head attends independently
        q, k, v = (t.view(B, T, self.heads, D // self.heads).transpose(1, 2) for t in (q, k, v))
        scores = q @ k.transpose(-2, -1) / math.sqrt(q.size(-1))          # (B, heads, T, T)
        mask = torch.ones(T, T, dtype=torch.bool, device=x.device).triu(1)  # True above the diagonal
        weights = scores.masked_fill(mask, float("-inf")).softmax(dim=-1)
        y = weights @ v
        return self.proj(y.transpose(1, 2).reshape(B, T, D))           # concatenate the heads

class Block(nn.Module):
    def __init__(self, d, heads):
        super().__init__()
        self.ln1, self.ln2 = nn.LayerNorm(d), nn.LayerNorm(d)
        self.attn = CausalSelfAttention(d, heads)
        self.mlp = nn.Sequential(nn.Linear(d, 4 * d), nn.GELU(), nn.Linear(4 * d, d))

    def forward(self, x):
        x = x + self.attn(self.ln1(x))                    # pre-norm, then a residual add
        return x + self.mlp(self.ln2(x))

class MiniGPT(nn.Module):
    def __init__(self, vocab, d=64, heads=4, layers=2, context=32):
        super().__init__()
        self.context = context
        self.tok = nn.Embedding(vocab, d)
        self.pos = nn.Embedding(context, d)               # learned positions
        self.blocks = nn.Sequential(*[Block(d, heads) for _ in range(layers)])
        self.ln_f = nn.LayerNorm(d)
        self.head = nn.Linear(d, vocab, bias=False)
        self.head.weight = self.tok.weight                # weight tying
        nn.init.normal_(self.tok.weight, std=0.02)        # small init: start near uniform guesses
        nn.init.normal_(self.pos.weight, std=0.02)

    def forward(self, idx):
        T = idx.size(1)
        x = self.tok(idx) + self.pos(torch.arange(T, device=idx.device))
        return self.head(self.ln_f(self.blocks(x)))       # (B, T, vocab) logits

    @torch.no_grad()
    def generate(self, idx, steps):
        for _ in range(steps):
            logits = self(idx[:, -self.context:])[:, -1]
            idx = torch.cat([idx, logits.argmax(-1, keepdim=True)], dim=1)   # greedy
        return idx

# Check 1: the hand-written attention matches PyTorch's fused kernel.
attn = CausalSelfAttention(64, 4)
x = torch.randn(2, 10, 64)
q, k, v = (t.view(2, 10, 4, 16).transpose(1, 2) for t in attn.qkv(x).split(64, dim=2))
ref = attn.proj(F.scaled_dot_product_attention(q, k, v, is_causal=True).transpose(1, 2).reshape(2, 10, 64))
print("matches SDPA:", torch.allclose(attn(x), ref, atol=1e-5))

# Check 2: changing a later token never changes earlier outputs.
x2 = x.clone()
x2[:, 7] += 1.0
print("causal:", torch.allclose(attn(x)[:, :7], attn(x2)[:, :7]), "| changed at 7:",
      not torch.allclose(attn(x)[:, 7], attn(x2)[:, 7]))

# Train on a tiny character corpus.
text = ("the content service stores lessons. the progress service stores progress. "
        "the quiz service stores quick checks. ") * 20
chars = sorted(set(text))
stoi = {c: i for i, c in enumerate(chars)}
data = torch.tensor([stoi[c] for c in text])
model = MiniGPT(vocab=len(chars))
print("parameters:", sum(p.numel() for p in model.parameters()), "| ln(vocab):", round(math.log(len(chars)), 3))
opt = torch.optim.AdamW(model.parameters(), lr=3e-3)

for step in range(301):
    starts = torch.randint(0, len(data) - 33, (32,))
    xb = torch.stack([data[s:s + 32] for s in starts])
    yb = torch.stack([data[s + 1:s + 33] for s in starts])            # targets: shifted by one
    loss = F.cross_entropy(model(xb).reshape(-1, len(chars)), yb.reshape(-1))
    opt.zero_grad()
    loss.backward()
    opt.step()
    if step % 100 == 0:
        print(f"step {step}: loss {loss.item():.3f}")

start = torch.tensor([[stoi[c] for c in "the pro"]])
print(repr("".join(chars[i] for i in model.generate(start, 40)[0].tolist())))
```

Expected output:

```text
matches SDPA: True
causal: True | changed at 7: True
parameters: 103360 | ln(vocab): 2.944
step 0: loss 2.969
step 100: loss 0.152
step 200: loss 0.088
step 300: loss 0.097
'the progress service stores progress. the quiz '
```

The hand-written attention matches PyTorch's fused kernel. Changing token 7 leaves outputs 0 to 6 untouched, which
proves the mask works, while output 7 changes. The first loss is 2.969, close to `ln(19)` = 2.944, so the
initialisation is sane. The loss then falls quickly because this corpus is one short paragraph repeated 20 times.
Greedy generation reproduces a sentence from it: the model has memorised its tiny training text, which is all this
data allows. The generated text and losses may differ on other PyTorch versions or CPUs.

## What real models change
Production LLMs keep this skeleton but change parts. Llama-style models use **RoPE** instead of learned position
embeddings, **RMSNorm** instead of LayerNorm, a gated **SwiGLU** MLP, and often grouped-query attention. They use
subword tokenisers instead of characters, and sample with temperature or top-k instead of greedy decoding. The
next lesson covers the KV cache and other tricks that make generation fast.

## Practice and self-review
1. Replace `float("-inf")` with `0.0` in `masked_fill` and rerun the causal check. Explain the result.
2. Remove the two `nn.init.normal_` lines. What is the first loss now, and why?
3. Change generation to sample from `logits.softmax(-1)` with `torch.multinomial`, with a temperature of 0.8.
4. Swap the manual attention for `F.scaled_dot_product_attention` inside `forward` and confirm the outputs match.
5. Count the parameters by hand for `d=64, heads=4, layers=2` and a vocabulary of 19, then check the printed total.

## References
- [PyTorch: scaled_dot_product_attention](https://pytorch.org/docs/stable/generated/torch.nn.functional.scaled_dot_product_attention.html)
- [Attention Is All You Need (original paper)](https://arxiv.org/abs/1706.03762)
- [nanoGPT: a minimal GPT training repository](https://github.com/karpathy/nanoGPT) (still readable, but its author
  marked it deprecated in November 2025)
- [nanochat: nanoGPT's successor, a full small chat model pipeline](https://github.com/karpathy/nanochat)
