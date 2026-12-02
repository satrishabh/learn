**Baseline:** Python 3.15, PyTorch 2.15, Transformers 5.25, PEFT 0.22. **Prerequisites:** "Using Hugging Face Transformers" in this topic, and the PyTorch training loop.

## What you will learn
When fine-tuning is the right tool and when it isn't, what full fine-tuning costs, and how LoRA and QLoRA adapt a
large model by training a tiny fraction of its weights. You will build a LoRA layer from scratch, then see the same
idea in the `peft` library.

## Choose the smallest change that works
Try the cheaper options first, in this order:
1. **Prompting**: clear instructions and a few examples. Fast to change and free to try.
2. **Retrieval (RAG)**: fetch relevant documents into the prompt. This is usually the better way to give a model
   new or changing facts, such as Sarvaikam's lesson catalogue.
3. **Fine-tuning**: continue training on your own examples. Use it for behaviour that prompts can't make reliable:
   a strict output format, a house style, or a small model that must do one narrow task well.

Whatever you choose, keep a held-out evaluation set and compare every attempt with the untuned model and the best
prompt. Without that comparison you can't tell whether fine-tuning helped.

## The cost of full fine-tuning
**Full fine-tuning** updates every weight. Training memory then holds the weights, a gradient for each weight, and
the optimiser's state: Adam keeps two extra values per weight. That is several times the memory needed just to run
the model. You also end up with a full copy of the model for every task you tune.

Cheaper options exist. **Feature extraction** freezes the model and trains only a new head, as in the
transfer-learning project. **Parameter-efficient fine-tuning (PEFT)** freezes the model and trains a small set of
new weights. LoRA is the best-known PEFT method.

## LoRA: a low-rank update
A layer computes `W x`. Fine-tuning learns a change `ΔW`. The LoRA paper's insight, supported by its experiments,
is that this change can be **low-rank**: well approximated by the product of two thin matrices. So LoRA freezes `W`
and learns `ΔW = (alpha / r) * B @ A`, where `A` is `r × d_in` and `B` is `d_out × r`, with a small rank `r` such
as 8.

- **Few parameters.** For a 4096 × 4096 layer, the full matrix has 16,777,216 weights. LoRA with `r = 8` trains
  8 × (4096 + 4096) = 65,536, about 0.4%.
- **Safe start.** `B` starts at zero, so the model begins exactly as the pretrained one.
- **No serving cost.** After training, add `B @ A` into `W` (merge), and inference is as fast as before. Or keep
  adapters separate and swap small per-task adapters on one shared base model.
- **Settings.** `r` sets capacity, `lora_alpha` scales the update, and `target_modules` picks which layers get
  adapters, often the attention projections.

**QLoRA** goes further. It loads the frozen base model in 4-bit precision (the NF4 data type) and trains LoRA
adapters in higher precision on top. That lets much larger models be fine-tuned on a single GPU. It relies on the
`bitsandbytes` library; check its documentation for supported hardware.

## LoRA with the peft library
`peft` wraps Transformers models. This snippet builds a tiny model from a config, so nothing is downloaded; with
a real model you would call `from_pretrained` instead.

```python
from peft import LoraConfig, get_peft_model
from transformers import LlamaConfig, LlamaForCausalLM

base = LlamaForCausalLM(LlamaConfig(vocab_size=1000, hidden_size=128, intermediate_size=256,
                                    num_hidden_layers=2, num_attention_heads=4, num_key_value_heads=2))
config = LoraConfig(r=8, lora_alpha=16, lora_dropout=0.05,
                    target_modules=["q_proj", "v_proj"], task_type="CAUSAL_LM")
model = get_peft_model(base, config)
model.print_trainable_parameters()    # trainable params: 7,168 || all params: 558,720 || trainable%: 1.2829
merged = model.merge_and_unload()     # after training: a plain model with the updates folded in
```

The names in `target_modules` come from the model's own layers; list them with `base.named_modules()`. Then train
with your usual loop or the Transformers `Trainer`. Format training examples exactly as the model will see them
in use, including its chat template. Watch for **overfitting** on small datasets, and check that general
ability hasn't dropped (**catastrophic forgetting**).

## Worked example
This builds LoRA from scratch on one layer. A "pretrained" 256 × 256 layer must learn a new task that needs a
rank-2 change to its weights. Save as `lora_demo.py` and run it.

```python
import torch
from torch import nn

class LoRALinear(nn.Module):
    """A frozen nn.Linear plus a trainable low-rank update: W x + (alpha / r) * B A x."""
    def __init__(self, base: nn.Linear, r: int, alpha: float):
        super().__init__()
        self.base = base
        for p in self.base.parameters():
            p.requires_grad = False                       # pretrained weights stay frozen
        self.A = nn.Parameter(torch.randn(r, base.in_features) * 0.01)
        self.B = nn.Parameter(torch.zeros(base.out_features, r))   # zero: training starts from the base model
        self.scale = alpha / r

    def forward(self, x):
        return self.base(x) + (x @ self.A.T @ self.B.T) * self.scale

    def merged(self) -> nn.Linear:
        """Fold the update into one plain Linear layer, so serving costs nothing extra."""
        out = nn.Linear(self.base.in_features, self.base.out_features)
        with torch.no_grad():
            out.weight.copy_(self.base.weight + self.scale * self.B @ self.A)
            out.bias.copy_(self.base.bias)
        return out

torch.manual_seed(0)
d = 256
pretrained = nn.Linear(d, d)                              # stands in for one layer of a big model
delta = torch.randn(d, 2) @ torch.randn(2, d) / d ** 0.5  # the new task needs a rank-2 change
X = torch.randn(2048, d)
with torch.no_grad():
    Y = X @ (pretrained.weight + delta).T + pretrained.bias
before = pretrained.weight.clone()

for r in (1, 4):
    torch.manual_seed(1)
    layer = LoRALinear(pretrained, r=r, alpha=2 * r)
    trainable = sum(p.numel() for p in layer.parameters() if p.requires_grad)
    opt = torch.optim.Adam([layer.A, layer.B], lr=1e-2)
    for step in range(301):
        loss = nn.functional.mse_loss(layer(X), Y)
        opt.zero_grad()
        loss.backward()
        opt.step()
    print(f"r={r}: {trainable} trainable of {trainable + d * d + d}, final loss {loss.item():.2e}")

print("base weights unchanged:", torch.equal(before, pretrained.weight))
merged = layer.merged()
with torch.no_grad():
    print("merged layer matches:", torch.allclose(merged(X), layer(X), atol=1e-4))
```

Expected output:

```text
r=1: 512 trainable of 66304, final loss 9.09e-01
r=4: 2048 trainable of 67840, final loss 1.02e-05
base weights unchanged: True
merged layer matches: True
```

With `r = 1` the adapter can't express a rank-2 change, and the loss stays high. With `r = 4` it fits almost
perfectly while training 2,048 weights, about 3% of the layer. The frozen weights never change, and the merged
layer gives the same outputs as base plus adapter. Exact loss values may differ slightly with other PyTorch
versions or CPUs.

## Practice and self-review
1. Try `r = 2`. Is it enough for this task? Explain using the rank of `delta`.
2. Initialise `B` randomly instead of with zeros. What is the loss at step 0, and why does that matter for a real
   pretrained model?
3. Compute the LoRA parameter count for `r = 16` on a 4096 × 11008 layer.
4. For each case, choose prompting, RAG or fine-tuning: answers must cite this week's lesson changes; output must
   always be valid JSON in one schema; a small model must label support tickets.
5. Why can many LoRA adapters share one deployed base model, but fully fine-tuned models can't?

## References
- [Hugging Face PEFT documentation](https://huggingface.co/docs/peft/index)
- [PEFT: LoRA developer guide](https://huggingface.co/docs/peft/developer_guides/lora)
- [LoRA: Low-Rank Adaptation of Large Language Models](https://arxiv.org/abs/2106.09685)
- [QLoRA: Efficient Finetuning of Quantized LLMs](https://arxiv.org/abs/2305.14314)
