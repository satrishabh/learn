## How a network learns

A neural network stacks layers of `y = activation(Wx + b)`. Non-linear activations (ReLU, GELU) let it model complex functions. Training minimizes a **loss** using **gradient descent**, and **backpropagation** computes gradients with the chain rule.

## Why activations matter

Each layer transforms the output of the layer before it. Without non-linear activations, stacked linear layers collapse into a single linear map, so the activation function is what gives depth its power.