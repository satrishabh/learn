**Baseline:** Python 3.15, PyTorch 2.15. **Prerequisites:** "Build a mini transformer block from scratch" in this topic.

## What you will learn
Where time and memory go when a transformer generates text, and the techniques that cut them: the KV cache and
grouped-query attention, fused attention kernels, quantisation and mixture of experts. You will implement a KV
cache and int8 and 4-bit weight quantisation.

## Where the cost goes
- **Prefill** processes the whole prompt in one parallel pass. It is limited by raw compute.
- **Decode** makes one token per step, and every step reads all the weights from memory. With small batches it is
  limited by **memory bandwidth**, not arithmetic.

So decoding gets faster when weights are smaller (quantisation), when fewer of them are read per token (mixture of
experts), or when each step repeats less work (KV cache).

## KV cache and grouped-query attention
Because of the causal mask, the keys and values of earlier tokens never change. Without a cache, step t recomputes
K and V for all t tokens. A **KV cache** stores them, so each step computes K and V only for the new token. The
output is identical and the repeated work disappears.

The price is memory: `2 × layers × kv_heads × head_dim × tokens × bytes per value` for each sequence. With long
contexts and many users, the cache can outgrow the weights. **Grouped-query attention (GQA)** lets several query
heads share one key/value head, shrinking the cache by that factor. **Multi-query attention** shares a single KV
head. Servers such as vLLM use **paged attention**, storing the cache in fixed-size blocks to avoid wasted memory.

## Fused attention kernels
Naive attention stores the full `T × T` score matrix in GPU memory. **FlashAttention** computes exactly the same
result in tiles that stay in fast on-chip memory, so that matrix is never stored and memory grows linearly with
sequence length. `F.scaled_dot_product_attention` picks a fused kernel like this when hardware and inputs allow.

## Quantisation
**Quantisation** stores weights in fewer bits. int8 instead of 16-bit floats halves memory and bytes read per token;
4-bit halves it again. Each row or group of weights keeps a floating-point **scale**. Smaller groups track the data
better at a small storage cost. Fewer bits means more rounding error, so always evaluate on your own task.

- **Round-to-nearest**, as in the example, is simple, but outlier weights hurt it at 4 bits.
- **GPTQ** and **AWQ** use a small calibration set to choose roundings or scales that protect important weights.
- **bitsandbytes** quantises on load in Transformers, including the NF4 type used by QLoRA.
- **GGUF** is llama.cpp's file format, with several quantisation types.

## Mixture of experts and other tricks
A **mixture-of-experts (MoE)** layer replaces one MLP with many expert MLPs and a small **router** that sends each
token to its top-k experts. Mixtral 8x7B, for example, routes each token to 2 of 8 experts. Compute per token
follows the **active** parameters, but memory must hold **all** of them. Training adds a load-balancing loss so
tokens don't crowd onto a few experts.

- **Speculative decoding**: a small draft model proposes several tokens and the large model checks them in one
  pass. With the right acceptance rule, the output follows the large model's distribution exactly.
- **Distillation**: train a small student model to imitate a large teacher.
- **Continuous batching**: servers add and remove requests from the running batch at every step.

## Worked example
Save as `efficiency.py` and run it. It takes seconds on a CPU.

```python
import torch

torch.manual_seed(0)
d = 64
Wq, Wk, Wv = (torch.randn(d, d) / d ** 0.5 for _ in range(3))
tokens = torch.randn(20, d)                       # embeddings of 20 tokens, produced one at a time

def attend(q, K, V):
    w = (q @ K.T / d ** 0.5).softmax(dim=-1)
    return w @ V

# 1. KV cache: generating token t needs K and V for tokens 0..t.
out_nocache, projections_nocache = [], 0
for t in range(len(tokens)):
    seen = tokens[: t + 1]
    K, V = seen @ Wk, seen @ Wv                     # recompute every past key and value
    projections_nocache += 2 * len(seen)
    out_nocache.append(attend(tokens[t] @ Wq, K, V))

out_cache, K_cache, V_cache, projections_cache = [], [], [], 0
for t in range(len(tokens)):
    K_cache.append(tokens[t] @ Wk)                  # only the new token is projected
    V_cache.append(tokens[t] @ Wv)
    projections_cache += 2
    out_cache.append(attend(tokens[t] @ Wq, torch.stack(K_cache), torch.stack(V_cache)))

print("same outputs:", torch.allclose(torch.stack(out_nocache), torch.stack(out_cache), atol=1e-6))
print("K/V projections without cache:", projections_nocache, "with cache:", projections_cache)

def kv_cache_bytes(layers, kv_heads, head_dim, seq_len, batch, bytes_per_value):
    return 2 * layers * kv_heads * head_dim * seq_len * batch * bytes_per_value   # 2 = K and V

for kv_heads in (32, 8):
    gib = kv_cache_bytes(32, kv_heads, 128, 8192, 1, 2) / 2 ** 30
    print(f"KV cache, 32 layers, {kv_heads} KV heads, 8192 tokens, fp16: {gib:.1f} GiB")

# 2. Quantisation: store weights as int8 with one fp32 scale per output row.
W = torch.randn(1024, 1024)
x = torch.randn(16, 1024)
scale = W.abs().amax(dim=1, keepdim=True) / 127
W_int8 = torch.round(W / scale).clamp(-127, 127).to(torch.int8)
W_back = W_int8.float() * scale                   # dequantise before (or inside) the matmul

def rel_error(a, b):
    return ((a - b).norm() / b.norm()).item()

print(f"fp32 {W.numel() * 4 / 2**20:.2f} MiB -> int8 {(W_int8.numel() + scale.numel() * 4) / 2**20:.2f} MiB")
print(f"int8 output error: {rel_error(x @ W_back.T, x @ W.T):.4f}")

groups = W.reshape(1024, -1, 64)                  # 4-bit: values -7..7, one scale per group of 64
s4 = groups.abs().amax(dim=2, keepdim=True) / 7
W4 = (torch.round(groups / s4).clamp(-7, 7) * s4).reshape(1024, 1024)
print(f"int4 output error: {rel_error(x @ W4.T, x @ W.T):.4f}")
```

Expected output:

```text
same outputs: True
K/V projections without cache: 420 with cache: 40
KV cache, 32 layers, 32 KV heads, 8192 tokens, fp16: 4.0 GiB
KV cache, 32 layers, 8 KV heads, 8192 tokens, fp16: 1.0 GiB
fp32 4.00 MiB -> int8 1.00 MiB
int8 output error: 0.0078
int4 output error: 0.1067
```

Both loops give the same outputs, but the cache does 40 K/V projections instead of 420, and the gap grows with the
square of the length. The formula shows a hypothetical model with 32 layers and 8,192 tokens of context: 4 GiB of
cache per sequence with 32 KV heads, 1 GiB when GQA shares each KV head among 4 query heads. Per-row int8 makes the
weights four times smaller than fp32 with under 1% output error. Naive 4-bit rounding is about 14 times worse,
which is why GPTQ and AWQ exist. Exact errors may differ slightly with other PyTorch versions.

## Practice and self-review
1. Compute the GQA cache for a batch of 16 sequences. Would it fit on a 24 GiB GPU next to 14 GiB of weights?
2. Change the 4-bit group size from 64 to 16 and to 1024. How do error and storage change?
3. Quantise `x` (the activations) to int8 too. Is the error larger or smaller than for weights alone?
4. An MoE layer has 8 experts of 10 million parameters each and routes to the top 2. How many expert parameters
   must be in memory, and how many are used per token?
5. Explain why decoding one token at a time is limited by memory bandwidth rather than compute.

## References
- [Hugging Face Transformers: KV cache strategies](https://huggingface.co/docs/transformers/kv_cache)
- [Hugging Face Transformers: quantization overview](https://huggingface.co/docs/transformers/main/en/quantization/overview)
- [FlashAttention (Dao et al., 2022)](https://arxiv.org/abs/2205.14135)
- [GQA: grouped-query attention (Ainslie et al., 2023)](https://arxiv.org/abs/2305.13245)
