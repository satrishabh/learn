## Adapt a pretrained model

Full fine-tuning updates every weight, which is expensive. **LoRA/QLoRA** (via the `peft` library) trains small adapter matrices instead, often on a single GPU. Always evaluate against a held-out set and a baseline.

## Choose the smallest change that works

Try better prompts or retrieval first. Fine-tune when you need a consistent output format or domain behaviour that prompts cannot reliably produce.