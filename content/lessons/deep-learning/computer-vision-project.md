## Build an image classifier

```python
import torch, torchvision
from torchvision import transforms

weights = torchvision.models.ResNet18_Weights.DEFAULT
model = torchvision.models.resnet18(weights=weights)
for p in model.parameters():
    p.requires_grad = False                      # freeze the backbone
model.fc = torch.nn.Linear(model.fc.in_features, 5)  # new head for 5 classes

train_tf = transforms.Compose([
    transforms.RandomResizedCrop(224),
    transforms.RandomHorizontalFlip(),
    weights.transforms(),
])

device = 'cuda' if torch.cuda.is_available() else 'cpu'
model.to(device)
opt = torch.optim.AdamW(model.fc.parameters(), lr=1e-3)
```

## Steps

Steps:

1. Organize images as `data/train/<class>/*.jpg` and load with `ImageFolder`
2. Train only the head for a few epochs
3. Unfreeze the last block and fine-tune with a lower learning rate
4. Evaluate with a confusion matrix
5. Export with `torch.onnx.export` or TorchScript for serving