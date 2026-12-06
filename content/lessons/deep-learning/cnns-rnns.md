**Baseline:** Python 3.15, PyTorch 2.15. **Prerequisites:** "Neurons, layers and activations" and "PyTorch training loop" in this topic.

## What you will learn
Why convolutional networks suit images, how recurrent networks handle sequences, and the limits that led to transformers.

## Convolutions: small filters reused everywhere
A fully connected layer on an image links every pixel to every output: millions of weights, and no notion that nearby pixels belong together. A **convolution** slides a small filter, say 3 by 3, across the image and computes a weighted sum at each position.

- **Local connectivity**: each output sees a small patch, as edges and textures are local.
- **Weight sharing**: one filter is reused everywhere, so it needs few parameters.

Stacked layers detect edges, then textures, parts and objects. **Pooling** shrinks the spatial size so later layers see a larger area. ResNet's **residual connections** made very deep CNNs trainable.

## Recurrent networks: memory carried step by step
An **RNN** reads a sequence one step at a time and updates a hidden state that summarizes everything so far. Plain RNNs suffer from **vanishing gradients**: the training signal from early steps shrinks at every step back, so they forget long context. **LSTMs** and **GRUs** add gates that learn what to keep. This helps, but long context stays hard.

Also, step t needs the result of step t-1, so one sequence cannot be processed in parallel, which wastes a GPU.

## What came next
Transformers replaced RNNs for most sequence tasks. Attention lets every position look at every other position directly, all computed in parallel. CNNs remain common for vision, especially on small devices.

## Worked example
```python
import torch
import torch.nn as nn

images = torch.randn(8, 3, 32, 32)               # batch, channels, height, width
conv = nn.Conv2d(3, 16, kernel_size=3, padding=1)
x = nn.MaxPool2d(2)(torch.relu(conv(images)))
print(x.shape)                                    # torch.Size([8, 16, 16, 16])
print(sum(p.numel() for p in conv.parameters()))  # 448

dense = nn.Linear(3 * 32 * 32, 16 * 32 * 32)      # same input and output sizes
print(sum(p.numel() for p in dense.parameters())) # 50348032

seq = torch.randn(4, 15, 10)                      # batch, time steps, features
lstm = nn.LSTM(input_size=10, hidden_size=20, batch_first=True)
out, (h, c) = lstm(seq)
print(out.shape, h.shape)  # torch.Size([4, 15, 20]) torch.Size([1, 4, 20])
```

Expected output:

```text
torch.Size([8, 16, 16, 16])
448
50348032
torch.Size([4, 15, 20]) torch.Size([1, 4, 20])
```

The convolution needs 448 parameters (16 filters of 3x3x3 plus 16 biases); the dense layer needs over 50 million. The LSTM returns an output for every time step, plus each sequence's final hidden state. `batch_first=True` applies only to the input and `out`. The hidden and cell states stay (layers, batch, hidden), which is why `h` is `[1, 4, 20]`.

## Practice and self-review
1. Change `padding=1` to `padding=0`. Predict the shape after pooling, then run it.
2. Set `bidirectional=True` on the LSTM. What happens to the last dimension of `out`?
3. Explain in two sentences why an RNN uses a GPU less efficiently than a CNN.

## References
- [PyTorch: Conv2d](https://pytorch.org/docs/stable/generated/torch.nn.Conv2d.html)
- [PyTorch: LSTM](https://pytorch.org/docs/stable/generated/torch.nn.LSTM.html)
