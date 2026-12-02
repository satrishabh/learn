**Baseline:** Python 3.15, PyTorch 2.15, torchvision 0.29, scikit-learn 1.9. **Prerequisites:** "CNNs and sequence models" and "Training at scale" in this topic.

## What you will learn
How to build an image classifier from a few hundred of your own photos by reusing a network pretrained on millions
of images. You will plan the data, freeze a backbone and train a new head, fine-tune deeper layers safely, read a
confusion matrix, and export the model for serving.

## Why transfer learning works
Training a CNN from scratch needs a lot of labelled images. But the early layers of any image network learn the
same things: edges, colours, textures and simple shapes. A network pretrained on ImageNet has already learned
these. You keep its **backbone** (the feature extractor), replace its final layer (the **head**) with one for your
classes, and train mostly the head. With little data, this usually beats training from scratch by a wide margin.

## Plan the data first
- **Layout**: `data/train/<class>/*.jpg` and `data/val/<class>/*.jpg`. `torchvision.datasets.ImageFolder` turns
  each folder name into a class.
- **Honest splits**: near-duplicate photos (burst shots, the same object on the same day) must not straddle train
  and validation, or the score is inflated. Split by session or source, not by single image.
- **Balance**: count images per class. If one class dominates, accuracy hides failures on the rare ones.
- **Preprocessing must match pretraining**. Each torchvision weights enum carries its own transforms. For
  `ResNet18_Weights.DEFAULT` that means resize to 256, centre-crop 224, and normalise with the ImageNet mean and
  standard deviation. Add random crops and flips to training data only.

## Two-stage fine-tuning
```python
import torch
from torchvision.models import ResNet18_Weights, resnet18

weights = ResNet18_Weights.DEFAULT
model = resnet18(weights=weights)              # downloads the pretrained weights on first use
preprocess = weights.transforms()              # the matching evaluation transforms

for p in model.parameters():
    p.requires_grad = False                    # stage 1: freeze the backbone
model.fc = torch.nn.Linear(model.fc.in_features, 5)   # new head: 512 inputs, 5 classes
opt = torch.optim.AdamW(model.fc.parameters(), lr=1e-3)

# Stage 2, after the head has converged: unfreeze the last block with a smaller learning rate.
for p in model.layer4.parameters():
    p.requires_grad = True
opt = torch.optim.AdamW([
    {"params": model.layer4.parameters(), "lr": 1e-4},
    {"params": model.fc.parameters(), "lr": 1e-3},
])
```

In stage 1 only the head's 2,565 weights train (512 × 5 + 5). Stage 2 also trains `layer4`, about 8.4 million
weights in total, with a learning rate ten times lower, so the pretrained features shift gently instead of being
wiped out.

One trap: `requires_grad = False` does **not** freeze batch-norm statistics. In `model.train()` mode, BatchNorm
layers keep updating their running mean and variance from your batches. With small batches that can hurt. Put the
frozen part in `eval()` mode during stage 1, or accept and measure the effect.

## Evaluate and ship
Look beyond accuracy. A **confusion matrix** shows which classes get mixed up, and looking at the misclassified
images often reveals label errors or missing data. To serve the model, `torch.export.export(model, (example,))`
captures it as a graph for deployment runtimes, and `torch.onnx.export` produces ONNX for ONNX Runtime.

## Worked example
Downloading ImageNet weights isn't needed to see the effect. This example builds its own small case from
scikit-learn's 8 × 8 digits. It "pretrains" a small CNN on digits 0 to 4, then learns digits 5 to 9 from only 10
labelled images each. Save as `transfer.py` and run it.

```python
import torch
from torch import nn
from sklearn.datasets import load_digits
from sklearn.metrics import confusion_matrix

torch.manual_seed(0)
X, y = load_digits(return_X_y=True)
X = torch.tensor(X / 16.0, dtype=torch.float32).reshape(-1, 1, 8, 8)   # N, channels, H, W
y = torch.tensor(y)

# Source task: digits 0-4, plenty of labels. Target task: digits 5-9, only 10 labels per class.
src = y < 5
X_src, y_src = X[src], y[src]
tgt_idx = torch.nonzero(~src).flatten()[torch.randperm(int((~src).sum()))]
y_tgt_all = y[tgt_idx] - 5
few = torch.cat([tgt_idx[y_tgt_all == c][:10] for c in range(5)])
few_set = set(few.tolist())
rest = torch.tensor([i for i in tgt_idx.tolist() if i not in few_set])
X_few, y_few, X_test, y_test = X[few], y[few] - 5, X[rest], y[rest] - 5

def backbone():
    return nn.Sequential(
        nn.Conv2d(1, 16, 3, padding=1), nn.ReLU(),
        nn.Conv2d(16, 32, 3, padding=1), nn.ReLU(), nn.MaxPool2d(2),   # 32 x 4 x 4
        nn.Flatten())

def train(model, X, y, params, epochs, lr):
    opt = torch.optim.Adam(params, lr=lr)
    for _ in range(epochs):
        model.train()
        for i in range(0, len(X), 32):
            opt.zero_grad()
            nn.functional.cross_entropy(model(X[i:i + 32]), y[i:i + 32]).backward()
            opt.step()

def accuracy(model, X, y):
    model.eval()
    with torch.no_grad():
        return (model(X).argmax(1) == y).float().mean().item()

# 1. "Pretrain" a backbone on the source task.
pretrained = nn.Sequential(backbone(), nn.Linear(512, 5))
train(pretrained, X_src, y_src, pretrained.parameters(), epochs=10, lr=1e-3)
print(f"source task accuracy: {accuracy(pretrained, X_src, y_src):.3f}")

# 2. From scratch on the 50 target images.
scratch = nn.Sequential(backbone(), nn.Linear(512, 5))
train(scratch, X_few, y_few, scratch.parameters(), epochs=30, lr=1e-3)

# 3. Transfer: freeze the pretrained backbone, train only a new head.
frozen = nn.Sequential(pretrained[0], nn.Linear(512, 5))
for p in frozen[0].parameters():
    p.requires_grad = False
train(frozen, X_few, y_few, frozen[1].parameters(), epochs=30, lr=1e-3)
trainable = sum(p.numel() for p in frozen.parameters() if p.requires_grad)

print(f"target, from scratch:       {accuracy(scratch, X_test, y_test):.3f}")
print(f"target, frozen + new head:  {accuracy(frozen, X_test, y_test):.3f} ({trainable} trainable weights)")

frozen.eval()
with torch.no_grad():
    pred = frozen(X_test).argmax(1)
print("confusion matrix (rows = true digit 5..9):")
print(confusion_matrix(y_test, pred))
```

Expected output:

```text
source task accuracy: 0.996
target, from scratch:       0.803
target, frozen + new head:  0.923 (2565 trainable weights)
confusion matrix (rows = true digit 5..9):
[[135   2   0   3  32]
 [  0 169   0   1   1]
 [  2   0 159   6   2]
 [  0   0   1 160   3]
 [  2   0   0  10 158]]
```

With only 50 labelled images, the network trained from scratch reaches about 80% accuracy. Reusing the frozen
backbone and training just a 2,565-weight head reaches about 92%, because strokes and curves learned from 0 to 4
also describe 5 to 9. The confusion matrix shows where it still fails: many 5s are read as 9s. That tells you
which class needs more examples. Exact numbers may vary with other PyTorch versions or CPUs, but the gap holds.

## Practice and self-review
1. Unfreeze the backbone in the transfer model and train everything with `lr=1e-4`. Does it beat the frozen version?
2. Change 10 labels per class to 3, then to 50. How does the gap between scratch and transfer change?
3. Add a random shift of one pixel as augmentation for the 50 training images. Does accuracy improve?
4. Explain why the validation transforms must not include random crops or flips.
5. In the ResNet code, print how many parameters have `requires_grad=True` after each stage.

## References
- [torchvision: models and pretrained weights](https://pytorch.org/vision/stable/models.html)
- [PyTorch tutorial: transfer learning for computer vision](https://pytorch.org/tutorials/beginner/transfer_learning_tutorial.html)
- [PyTorch: torch.export](https://pytorch.org/docs/stable/export.html)
