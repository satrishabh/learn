**Baseline:** Python 3.15, PyTorch 2.15 (CPU build), scikit-learn 1.9 for the data. **Prerequisites:** "Neurons, layers and activations" in this topic, and the train/test split from the Machine Learning topic.

## What you will learn
How to write the standard PyTorch training loop and understand every line of it. You will use tensors and
autograd, define a model as an `nn.Module`, feed it mini-batches with a `DataLoader`, and evaluate it correctly.

## Tensors and autograd
A **tensor** is PyTorch's array. It works much like a NumPy array, and it also knows which device it lives on
(CPU or GPU) and whether to track gradients.

- Layers expect `float32` inputs. NumPy arrays are usually `float64`, so convert with
  `torch.tensor(a, dtype=torch.float32)`. Mixing them gives a dtype error.
- By convention the first dimension is the **batch**: a batch of 16 flowers with 4 features is shape `(16, 4)`.

**Autograd** records the operations on tensors that need gradients. Calling `loss.backward()` runs
backpropagation and stores each parameter's gradient in its `.grad`. Gradients **add up** across `backward()`
calls by design, which is why every step starts with `zero_grad()`.

## Models, losses and optimisers
A model is a class that subclasses `nn.Module`. You create layers in `__init__` and describe the forward pass in
`forward`. PyTorch finds every layer's weights for you through `model.parameters()`. For a simple stack,
`nn.Sequential` saves typing.

`nn.CrossEntropyLoss` is the standard loss for classes, and it has two traps:
- It expects **raw scores (logits)**, not probabilities. It applies log-softmax internally, so adding your own
  softmax layer makes training worse.
- Targets are usually **class indices** as `int64` (`torch.long`), such as `tensor([0, 2, 1])`. It also accepts
  **class probabilities** as `float32` with the same shape as the logits, for blended labels or label smoothing. An
  `int64` one-hot tensor is neither, so convert it with `argmax(dim=1)`.

The **optimiser** updates weights from gradients. `Adam` is a forgiving default; plain `SGD` with momentum is
also common.

## Mini-batches and the loop
A `Dataset` returns one example at a time, and a `DataLoader` groups them into **mini-batches**. With
`shuffle=True` the order changes every **epoch** (one pass over the training data). Mini-batches give frequent,
cheap updates, and the noise between batches helps training.

Every step does the same four things:
1. `opt.zero_grad()` clears the old gradients.
2. Forward pass and loss: `loss = loss_fn(model(xb), yb)`.
3. `loss.backward()` computes new gradients.
4. `opt.step()` updates the weights.

For evaluation, call `model.eval()` and wrap the code in `torch.no_grad()`. `eval()` switches layers such as
dropout and batch norm to inference behaviour. `no_grad()` skips recording the graph, which saves memory and time.
Call `model.train()` before training again. Use `loss.item()` to get a plain Python number for logging; keeping
the tensor keeps its graph alive.

## Worked example
Save as `train_iris.py` and run it. It trains a small network on the iris flowers from the Machine Learning topic.

```python
import torch
from torch import nn
from torch.utils.data import DataLoader, TensorDataset
from sklearn.datasets import load_iris
from sklearn.model_selection import train_test_split
from sklearn.preprocessing import StandardScaler

torch.manual_seed(0)

X, y = load_iris(return_X_y=True)
X_tr, X_te, y_tr, y_te = train_test_split(X, y, test_size=0.25, stratify=y, random_state=0)
scaler = StandardScaler().fit(X_tr)                       # fit on training rows only
X_tr, X_te = scaler.transform(X_tr), scaler.transform(X_te)

# NumPy gives float64 and int64; PyTorch layers want float32 inputs and int64 class labels.
train_ds = TensorDataset(torch.tensor(X_tr, dtype=torch.float32), torch.tensor(y_tr))
test_X = torch.tensor(X_te, dtype=torch.float32)
test_y = torch.tensor(y_te)
loader = DataLoader(train_ds, batch_size=16, shuffle=True)

class Classifier(nn.Module):
    def __init__(self, n_in, n_hidden, n_out):
        super().__init__()
        self.net = nn.Sequential(nn.Linear(n_in, n_hidden), nn.ReLU(), nn.Linear(n_hidden, n_out))

    def forward(self, x):
        return self.net(x)                                # raw scores (logits), no softmax

model = Classifier(4, 16, 3)
print("parameters:", sum(p.numel() for p in model.parameters()))
loss_fn = nn.CrossEntropyLoss()                           # applies log-softmax itself
opt = torch.optim.Adam(model.parameters(), lr=0.01)

for epoch in range(1, 31):
    model.train()
    total = 0.0
    for xb, yb in loader:
        opt.zero_grad()                                   # 1. clear old gradients
        loss = loss_fn(model(xb), yb)                     # 2. forward pass and loss
        loss.backward()                                   # 3. backpropagation
        opt.step()                                        # 4. update the weights
        total += loss.item() * len(xb)
    if epoch % 10 == 0:
        model.eval()
        with torch.no_grad():                             # no graph needed for evaluation
            acc = (model(test_X).argmax(dim=1) == test_y).float().mean().item()
        print(f"epoch {epoch}: train loss {total / len(train_ds):.3f}, test accuracy {acc:.3f}")

idx = [int((test_y == c).nonzero()[0, 0]) for c in range(3)]   # one test flower per class
with torch.no_grad():
    probs = model(test_X[idx]).softmax(dim=1)                 # softmax only to read probabilities
print(probs.round(decimals=2))
print("true:", test_y[idx].tolist())
```

Expected output:

```text
parameters: 131
epoch 10: train loss 0.182, test accuracy 0.974
epoch 20: train loss 0.100, test accuracy 0.974
epoch 30: train loss 0.078, test accuracy 1.000
tensor([[1.0000, 0.0000, 0.0000],
        [0.0000, 1.0000, 0.0000],
        [0.0000, 0.2700, 0.7300]])
true: [0, 1, 2]
```

The model has 131 parameters: 4 × 16 weights plus 16 biases, then 16 × 3 weights plus 3 biases. The training loss
falls each epoch and test accuracy reaches 1.0 on this small test set. The last lines apply softmax only to read
probabilities. The model is sure about the setosa and versicolor examples. It gives the virginica example 0.27 for
versicolor, because those two species overlap in their measurements. `torch.manual_seed(0)` makes runs
repeatable on one machine; other PyTorch versions or CPUs may print slightly different numbers.

## Practice and self-review
1. Delete `opt.zero_grad()` and run again. What happens to the loss, and why?
2. Add `nn.Softmax(dim=1)` as the last layer of `self.net`. Compare the loss curve and explain the difference.
3. Leave `dtype=torch.float32` out of the training tensor. Read the error message.
4. Change `batch_size` to 1 and then to 112 (the whole training set). How do speed and the loss curve change?
5. Move the evaluation out of `torch.no_grad()` and check `requires_grad` on the output. Why does it matter?

## References
- [PyTorch tutorial: optimising model parameters](https://pytorch.org/tutorials/beginner/basics/optimization_tutorial.html)
- [PyTorch: datasets and DataLoader (torch.utils.data)](https://pytorch.org/docs/stable/data.html)
- [PyTorch: CrossEntropyLoss](https://pytorch.org/docs/stable/generated/torch.nn.CrossEntropyLoss.html)
- [PyTorch: reproducibility](https://pytorch.org/docs/stable/notes/randomness.html)
