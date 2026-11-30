## Write a training loop

```python
import torch, torch.nn as nn

model = nn.Sequential(nn.Linear(4, 32), nn.ReLU(), nn.Linear(32, 3))
opt = torch.optim.Adam(model.parameters(), lr=1e-3)
loss_fn = nn.CrossEntropyLoss()

for epoch in range(100):
    opt.zero_grad()
    loss = loss_fn(model(X), y)
    loss.backward()
    opt.step()
```

## The steps in each epoch

Clear the old gradients, run the forward pass, compute the loss, call `backward()` to compute gradients, then call `step()` to update the weights. Forgetting `zero_grad()` makes gradients accumulate across batches.