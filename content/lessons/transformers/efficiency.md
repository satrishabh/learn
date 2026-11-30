## Serving large models

Serving large models is expensive. Key techniques:

| Technique | Idea |
|---|---|
| **KV cache** | reuse keys/values of previous tokens during generation |
| **FlashAttention** | IO-aware attention kernel, faster with less memory |
| **Quantization** | 8-bit / 4-bit weights (GPTQ, AWQ, GGUF) cut memory 2-4x |
| **Mixture of Experts** | route each token to a few expert MLPs (Mixtral, DeepSeek) |
| **Speculative decoding** | a small draft model proposes tokens and the big one verifies them |
| **Distillation** | train a small student to mimic a large teacher |

## Load a quantized model

```python
from transformers import AutoModelForCausalLM, BitsAndBytesConfig
model = AutoModelForCausalLM.from_pretrained(
    'mistralai/Mistral-7B-Instruct-v0.3',
    quantization_config=BitsAndBytesConfig(load_in_4bit=True),
    device_map='auto')
```