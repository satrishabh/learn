**Baseline:** Python 3.15, NumPy 2.5. **Prerequisites:** "What is machine learning?" in the Machine Learning topic, and NumPy arrays with matrix multiplication (`@`).

## What you will learn
What a neuron computes, how neurons form layers and layers form a network, why activation functions are essential,
and how a network learns with a loss, gradient descent and backpropagation. You will do all of it in plain NumPy,
so nothing is hidden. The next lesson hands the bookkeeping to PyTorch.

## A neuron, then a layer
A **neuron** takes inputs `x`, multiplies each by a **weight**, adds a **bias**, and passes the sum through an
**activation function**: `activation(w · x + b)`. The weights and bias are the parameters that training sets.

A **layer** is many neurons reading the same inputs. Stack their weight vectors as rows of a matrix `W` and the
whole layer is one matrix multiply: `h = activation(W @ x + b)`. With a batch of inputs as rows of `X`, it becomes
`activation(X @ W.T + b)`. Getting these shapes right is most of the work in practice.

A **network** chains layers. The inputs feed the first layer, each **hidden layer** feeds the next, and the
**output layer** gives the prediction. "Deep" just means several hidden layers.

## Activations: why depth needs non-linearity
Without an activation, two layers compute `B @ (A @ x)`, which equals `(B @ A) @ x`: one linear layer. Any
number of linear layers collapse into one, and a linear model can't even learn XOR. The activation between layers
breaks that collapse.

| Activation | Formula or shape | Typical use |
|---|---|---|
| ReLU | `max(0, z)` | Default for hidden layers: cheap, and its gradient doesn't shrink for positive inputs |
| GELU | a smooth ReLU | Hidden layers in transformers |
| Sigmoid | squashes to (0, 1) | Output for a yes/no probability |
| Tanh | squashes to (-1, 1) | Older recurrent networks |
| Softmax | turns a vector into probabilities that sum to 1 | Output for one-of-many classes |

Traps: sigmoid and tanh **saturate**. For large inputs their slope is nearly zero, so deep stacks of them learn
slowly. A ReLU that always receives negative input outputs zero forever, a "dead" neuron. And starting every
hidden weight at zero makes all neurons in a layer identical forever, so networks start from small random weights.

## How a network learns
1. **Forward pass**: compute predictions from the inputs.
2. **Loss**: one number for how wrong they are. Use mean squared error for numbers and cross-entropy (log loss) for
   classes.
3. **Gradients**: for every parameter, how much the loss changes if it moves a little.
4. **Gradient descent**: move each parameter a small step against its gradient: `w = w - lr * grad`.

The **learning rate** `lr` sets the step size. Too large and the loss jumps around or explodes; too small and
training crawls.

**Backpropagation** computes all the gradients efficiently with the chain rule. It starts at the loss and works
backwards, multiplying the local slope of each step. For a sigmoid neuron with log loss, the chain rule simplifies
neatly: the gradient at the weighted sum is just `prediction - label`. Frameworks such as PyTorch do this for any
network automatically.

## Worked example
Save as `neurons.py` and run `python neurons.py`.

```python
import numpy as np

def relu(z):
    return np.maximum(z, 0)

# 1. XOR: no straight line separates it, but one hidden layer with ReLU can.
X = np.array([[0, 0], [0, 1], [1, 0], [1, 1]], dtype=float)
W1 = np.array([[1.0, 1.0], [1.0, 1.0]])        # two hidden neurons, two inputs each
b1 = np.array([0.0, -1.0])
W2 = np.array([1.0, -2.0])                      # output neuron
hidden = relu(X @ W1.T + b1)                   # layer 1: weighted sums, then ReLU
print("hidden:", hidden.tolist())
print("XOR:   ", (hidden @ W2).tolist())       # layer 2: a linear output

# 2. Without an activation, two linear layers collapse into one.
rng = np.random.default_rng(0)
A, B = rng.normal(size=(3, 2)), rng.normal(size=(1, 3))
x = rng.normal(size=2)
print("collapse:", np.allclose(B @ (A @ x), (B @ A) @ x))

# 3. Learn one sigmoid neuron by gradient descent (the AND function).
y = np.array([0, 0, 0, 1], dtype=float)
w, b, lr = np.zeros(2), 0.0, 1.0
for step in range(1001):
    p = 1 / (1 + np.exp(-(X @ w + b)))         # forward pass
    loss = -np.mean(y * np.log(p) + (1 - y) * np.log(1 - p))
    grad_z = (p - y) / len(y)                  # chain rule: dLoss/dz for sigmoid + log loss
    w -= lr * (X.T @ grad_z)                   # dLoss/dw = x * dLoss/dz
    b -= lr * grad_z.sum()
    if step in (0, 100, 1000):
        print(f"step {step:4d} loss {loss:.3f}")
print("AND predictions:", p.round(2).tolist())
```

Expected output:

```text
hidden: [[0.0, 0.0], [1.0, 0.0], [1.0, 0.0], [2.0, 1.0]]
XOR:    [0.0, 1.0, 1.0, 0.0]
collapse: True
step    0 loss 0.693
step  100 loss 0.143
step 1000 loss 0.017
AND predictions: [0.0, 0.02, 0.02, 0.97]
```

Part 1 uses hand-picked weights. The first hidden neuron counts the 1s in the input. The second only fires when
both inputs are 1, and the output subtracts it twice, so the count of 2 becomes 0. That is XOR. Part 2 shows that
two linear layers equal one. In part 3, one neuron learns AND from scratch: the loss starts at 0.693 (ln 2, a 50/50
guess) and falls as gradient descent adjusts the weights. Starting at zero is fine here because there is only one
neuron, so there is no symmetry to break.

## Practice and self-review
1. Set `b1 = [0.0, 0.0]` in part 1. Which output changes, and why?
2. Change the learning rate in part 3 to 0.01, then to 50. Describe both loss curves.
3. Try to learn XOR with the single neuron from part 3. What loss does it get stuck at, and why?
4. Write out the shapes of `X`, `W1`, `hidden` and the output in part 1.
5. Explain, without code, why a network of linear layers can't be deeper than one layer in any useful sense.

## References
- [NumPy: the absolute basics for beginners](https://numpy.org/doc/stable/user/absolute_beginners.html)
- [PyTorch: torch.nn building blocks and activations](https://pytorch.org/docs/stable/nn.html)
- [PyTorch: automatic differentiation with torch.autograd](https://pytorch.org/tutorials/beginner/basics/autogradqs_tutorial.html)
