**Baseline:** Python 3.15, PyTorch 2.15, scikit-learn 1.9 for the data. **Prerequisites:** "PyTorch training loop" and "CNNs and sequence models" in this topic.

## What you will learn
How to make training reliable before you make it big: sanity checks, regularisation, learning-rate schedules,
gradient clipping and early stopping. Then how training scales: mixed precision, gradient accumulation, and
spreading work over several GPUs with DDP and FSDP.

## Start small and debug first
Most failed training runs are bugs, not a lack of compute. Before scaling anything:
- **Get a baseline.** Train a simple model and record its validation score.
- **Overfit one batch.** A correct model and loop can drive the loss on 32 examples close to zero. If it can't,
  look for a bug: wrong labels, a missing `zero_grad()`, or a softmax before `CrossEntropyLoss`.
- **Change one thing at a time** and log every run's settings and scores, so you know what helped.

## Generalise: regularisation and early stopping
A big network can memorise its training data. These tools push it to generalise:
- **Weight decay** shrinks weights a little every step. Use `AdamW`, which applies decay separately from the
  gradient update. Plain `Adam` with `weight_decay` mixes it into the gradient and is less effective.
- **Dropout** zeroes a random share of activations during training only. That is one reason `model.eval()` matters.
- **Data augmentation** creates new training examples by flipping, cropping or adding noise.
- **Early stopping** watches the validation score, keeps the best weights, and stops after `patience` epochs
  without improvement. Restore the best checkpoint at the end, not the last one.

## Optimise stably: learning rate and gradients
The learning rate matters more than any other setting. Schedules help:
- **Warmup** starts with a small rate, so early, noisy gradients don't wreck the random initial weights.
- **Decay** (cosine or linear) lowers the rate later, so the model settles into a good minimum.
- `OneCycleLR` does both. It steps **once per batch**, not per epoch. Mixing these up is a common bug.

**Gradient clipping** (`clip_grad_norm_`) caps the size of each update. It guards against the occasional huge
gradient, which is common in RNNs and transformers.

## Go faster and bigger
- **Use the GPU**: move the model and every batch with `.to(device)`. Give the `DataLoader` `num_workers` so data
  loading doesn't starve the GPU.
- **Mixed precision** runs most maths in 16-bit floats, which saves memory and is much faster on modern GPUs.
  `bfloat16` has the same range as `float32` and needs no extra step. `float16` needs a gradient scaler so small
  gradients don't round to zero:

```python
scaler = torch.amp.GradScaler("cuda")
with torch.autocast(device_type="cuda", dtype=torch.float16):
    loss = loss_fn(model(xb), yb)
scaler.scale(loss).backward()
scaler.unscale_(opt)                          # unscale before clipping
torch.nn.utils.clip_grad_norm_(model.parameters(), max_norm=1.0)
scaler.step(opt)
scaler.update()
```

- **Gradient accumulation** simulates a bigger batch than fits in memory. Divide each loss by `accum`, call
  `backward()` every batch, and call `opt.step()` and `opt.zero_grad()` only every `accum` batches.
- **DistributedDataParallel (DDP)** runs one process per GPU, each with a full copy of the model and its own share
  of the data (`DistributedSampler`). During `backward()`, DDP averages the gradients across processes, so every
  copy takes the same step. Launch it with `torchrun --nproc_per_node=4 train.py`.
- **FSDP** (`fully_shard`) shards the parameters, gradients and optimiser state across GPUs. Use it when the
  model's training state doesn't fit on one GPU.
- **Transfer learning** often beats all of this: start from a pretrained model instead of from scratch. The next
  lesson is a full project on it.

## Worked example
This trains a small network on scikit-learn's 8 × 8 digit images and uses most of the tools above on a CPU. Save
as `train_digits.py` and run it.

```python
import copy
import torch
from torch import nn
from torch.utils.data import DataLoader, TensorDataset
from sklearn.datasets import load_digits
from sklearn.model_selection import train_test_split

torch.manual_seed(0)
X, y = load_digits(return_X_y=True)                     # 1797 images of 8x8 pixels, values 0-16
X = torch.tensor(X / 16.0, dtype=torch.float32)
y = torch.tensor(y)
X_tr, X_val, y_tr, y_val = train_test_split(X, y, test_size=0.3, stratify=y, random_state=0)

def make_model(dropout):
    return nn.Sequential(nn.Linear(64, 256), nn.ReLU(), nn.Dropout(dropout),
                         nn.Linear(256, 256), nn.ReLU(), nn.Dropout(dropout),
                         nn.Linear(256, 10))

def accuracy(model, X, y):
    model.eval()
    with torch.no_grad():
        return (model(X).argmax(1) == y).float().mean().item()

loss_fn = nn.CrossEntropyLoss()

# 1. Sanity check: a healthy model and loop can memorise one small batch.
model = make_model(dropout=0.0)
opt = torch.optim.AdamW(model.parameters(), lr=1e-3)
xb, yb = X_tr[:32], y_tr[:32]
for _ in range(200):
    opt.zero_grad()
    loss = loss_fn(model(xb), yb)
    loss.backward()
    opt.step()
print(f"one-batch loss after 200 steps: {loss.item():.4f}")

# 2. The real run: AdamW with weight decay, dropout, warmup + cosine schedule,
#    gradient clipping and early stopping on the validation set.
model = make_model(dropout=0.2)
opt = torch.optim.AdamW(model.parameters(), lr=3e-3, weight_decay=0.01)
loader = DataLoader(TensorDataset(X_tr, y_tr), batch_size=64, shuffle=True)
max_epochs, patience = 60, 8
total_steps = max_epochs * len(loader)
sched = torch.optim.lr_scheduler.OneCycleLR(opt, max_lr=3e-3, total_steps=total_steps, pct_start=0.1)

best_acc, best_epoch, best_state, bad_epochs = 0.0, 0, None, 0
for epoch in range(1, max_epochs + 1):
    model.train()
    for xb, yb in loader:
        opt.zero_grad()
        loss_fn(model(xb), yb).backward()
        torch.nn.utils.clip_grad_norm_(model.parameters(), max_norm=1.0)
        opt.step()
        sched.step()                                     # OneCycleLR steps once per batch
    val_acc = accuracy(model, X_val, y_val)
    if val_acc > best_acc:
        best_acc, best_epoch, bad_epochs = val_acc, epoch, 0
        best_state = copy.deepcopy(model.state_dict())
    else:
        bad_epochs += 1
    if epoch % 5 == 0 or bad_epochs == patience:
        print(f"epoch {epoch:2d} lr {sched.get_last_lr()[0]:.5f} val acc {val_acc:.3f}")
    if bad_epochs == patience:
        print(f"early stop: no improvement for {patience} epochs")
        break

model.load_state_dict(best_state)                        # roll back to the best checkpoint
print(f"best val acc {best_acc:.3f} at epoch {best_epoch}, train acc {accuracy(model, X_tr, y_tr):.3f}")
```

Expected output:

```text
one-batch loss after 200 steps: 0.0013
epoch  5 lr 0.00282 val acc 0.937
epoch 10 lr 0.00296 val acc 0.965
epoch 15 lr 0.00280 val acc 0.967
epoch 20 lr 0.00253 val acc 0.980
epoch 25 lr 0.00217 val acc 0.976
epoch 30 lr 0.00176 val acc 0.976
epoch 32 lr 0.00158 val acc 0.980
early stop: no improvement for 8 epochs
best val acc 0.985 at epoch 24, train acc 0.999
```

The one-batch check passes: the loss falls to about 0.001, so the model and loop can learn. In the real run, the
learning rate rises during the first 6 epochs (10% of the 60 planned), then follows a cosine curve down. Validation
accuracy peaks at epoch 24. After 8 epochs without improvement, training stops at epoch 32 and the best weights
are restored. Exact numbers may differ slightly with other PyTorch versions or CPUs.

## Practice and self-review
1. Set `patience` to 100 so training runs all 60 epochs. Does the final validation accuracy beat the best one?
2. Replace `AdamW(..., weight_decay=0.01)` with `Adam` and no decay, and `dropout=0.2` with `0.0`. Compare the gap
   between train and validation accuracy.
3. Move `sched.step()` to the end of each epoch. Print the learning rate and explain what went wrong.
4. Add gradient accumulation with `accum = 4` and `batch_size=16`. Which effective batch size does it match?
5. Explain why each DDP process needs a `DistributedSampler`.

## References
- [PyTorch: torch.optim and learning-rate schedulers](https://pytorch.org/docs/stable/optim.html)
- [PyTorch: automatic mixed precision (torch.amp)](https://pytorch.org/docs/stable/amp.html)
- [PyTorch tutorial: getting started with DistributedDataParallel](https://pytorch.org/tutorials/intermediate/ddp_tutorial.html)
- [PyTorch: FSDP2 fully_shard](https://pytorch.org/docs/stable/distributed.fsdp.fully_shard.html)
