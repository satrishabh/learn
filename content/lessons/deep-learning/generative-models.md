**Baseline:** Python 3.15, PyTorch 2.15. **Prerequisites:** "Training at scale" in this topic; the transfer-learning project helps but isn't required.

## What you will learn
How generative models differ from classifiers, and how the three main families work: autoencoders and VAEs, GANs,
and diffusion models. You will see the strengths and failure modes of each, then build a tiny diffusion model that
learns to create new samples from noise.

## From labels to data
A classifier learns to map an input to a label. A **generative model** learns what the data itself looks like, so
it can produce new examples that resemble the training set: images, audio, molecules or rows of a table. The hard
part is that "looks like the data" has no single right answer to compare against, so both training and evaluation
are harder than for classifiers.

## Autoencoders and VAEs
An **autoencoder** has an encoder that squeezes the input into a small **latent** vector and a decoder that
rebuilds the input from it. Training minimises the reconstruction error. Uses include compression, denoising and
anomaly detection: inputs unlike the training data reconstruct badly. But you can't sample from it well. Random
latent vectors often fall in gaps the decoder never learned, and decode to nonsense.

A **variational autoencoder (VAE)** fixes that. The encoder outputs a mean and a spread for each input, and the
loss adds a KL-divergence term that pulls these towards a standard normal distribution. The latent space becomes
smooth, so you can sample `z ~ N(0, I)` and decode it. To backpropagate through the random sampling, VAEs use the
**reparameterisation trick**: `z = mean + std * noise`, with the noise as a separate input. VAE samples tend to be
blurry. Their encoders survive in modern systems as compressors, as you will see below.

## GANs
A **generative adversarial network** trains two networks against each other. The **generator** turns random noise
into fake samples. The **discriminator** tries to tell fakes from real data. Each improves by beating the other.
GANs produce sharp images and sample in one forward pass, which is fast. But training is unstable. A classic
failure is **mode collapse**, where the generator produces only a few kinds of output that fool the discriminator
and ignores the rest of the data.

## Diffusion models
**Diffusion models** learn to undo noise:
1. **Forward process**: add a little Gaussian noise over T steps until the data is pure noise. Any step has a
   closed form: `x_t = sqrt(a_bar_t) * x_0 + sqrt(1 - a_bar_t) * noise`, where `a_bar_t` shrinks towards 0.
2. **Training**: pick a random step, noise a real example to that step, and train a network to predict the noise
   that was added. The loss is plain mean squared error, which makes training stable.
3. **Sampling**: start from pure noise and run the network backwards, removing a little predicted noise at each
   step.

Sampling takes many network calls, so it is slow. Faster samplers cut the number of steps. **Latent diffusion**,
used by Stable Diffusion, runs the process in the small latent space of an autoencoder instead of on pixels, which
is far cheaper. Text conditioning feeds a prompt's embedding into the denoiser, usually through cross-attention.

| Family | Sample quality | Sampling speed | Training |
|---|---|---|---|
| VAE | often blurry | fast, one pass | stable |
| GAN | sharp | fast, one pass | unstable, mode collapse |
| Diffusion | sharp and diverse | slow, many steps | stable |

For real projects, Hugging Face's `diffusers` library provides pretrained pipelines. Check each model's licence
and card, and remember that generated content can reproduce training data.

## Worked example
A complete diffusion model in about 50 lines. The "data" is one number per example, drawn from two clusters at -2
and +2. The model must learn to turn pure noise into samples from both clusters. Save as `tiny_diffusion.py` and
run it; it takes well under a minute on a laptop CPU.

```python
import torch
from torch import nn

torch.manual_seed(0)

def sample_data(n):                                      # real data: two clusters, at -2 and +2
    centre = torch.where(torch.rand(n, 1) < 0.5, -2.0, 2.0)
    return centre + 0.3 * torch.randn(n, 1)

# Forward process: x_t = sqrt(a_bar_t) * x_0 + sqrt(1 - a_bar_t) * noise
T = 50
betas = torch.linspace(1e-3, 0.2, T)
alphas = 1 - betas
a_bar = torch.cumprod(alphas, dim=0)
print(f"signal left at t=0: {a_bar[0].sqrt():.3f}, at t={T - 1}: {a_bar[-1].sqrt():.3f}")

# The model sees a noisy x_t and the step t, and predicts the noise that was added.
model = nn.Sequential(nn.Linear(2, 128), nn.SiLU(), nn.Linear(128, 128), nn.SiLU(), nn.Linear(128, 1))
opt = torch.optim.Adam(model.parameters(), lr=2e-3)

for step in range(3001):
    x0 = sample_data(256)
    t = torch.randint(0, T, (256,))
    noise = torch.randn_like(x0)
    ab = a_bar[t].unsqueeze(1)
    xt = ab.sqrt() * x0 + (1 - ab).sqrt() * noise
    loss = nn.functional.mse_loss(model(torch.cat([xt, t.unsqueeze(1) / T], dim=1)), noise)
    opt.zero_grad()
    loss.backward()
    opt.step()
    if step % 1000 == 0:
        print(f"step {step}: loss {loss.item():.3f}")

# Reverse process: start from pure noise and remove a little predicted noise at each step.
with torch.no_grad():
    x = torch.randn(2000, 1)
    for t in reversed(range(T)):
        t_in = torch.full((2000, 1), t / T)
        eps = model(torch.cat([x, t_in], dim=1))
        x = (x - betas[t] / (1 - a_bar[t]).sqrt() * eps) / alphas[t].sqrt()
        if t > 0:
            x = x + betas[t].sqrt() * torch.randn_like(x)

right = x[x > 0]
left = x[x <= 0]
print(f"share of samples above 0: {len(right) / len(x):.2f}")
print(f"left mode:  mean {left.mean():.2f}, std {left.std():.2f}")
print(f"right mode: mean {right.mean():.2f}, std {right.std():.2f}")
```

Expected output:

```text
signal left at t=0: 0.999, at t=49: 0.067
step 0: loss 1.099
step 1000: loss 0.438
step 2000: loss 0.389
step 3000: loss 0.401
share of samples above 0: 0.49
left mode:  mean -2.07, std 0.31
right mode: mean 2.01, std 0.30
```

After the forward process only 0.067 of the original signal remains, so step 49 is almost pure noise. The loss
falls, then levels off, because predicting random noise can never be perfect. The samples land in both clusters in
roughly equal shares, with means near -2 and +2 and spreads near the true 0.3. Each step draws fresh data, so there
is no fixed training set to copy: the model learned the shape of the distribution. A GAN on the same data risks
collapsing onto one cluster. Exact numbers may differ slightly with other PyTorch versions or CPUs.

## Practice and self-review
1. Change the data to three clusters at -3, 0 and +3. Does the model find all three?
2. Set `T = 10`, keeping the same beta range. What happens to the remaining signal and to the samples?
3. Remove the step input (feed only `x`). Why does sampling get worse?
4. Write the reparameterisation trick for a VAE in one line of PyTorch, and explain why it's needed.
5. For each family, name one task where you would choose it.

## References
- [Denoising Diffusion Probabilistic Models (Ho et al., 2020)](https://arxiv.org/abs/2006.11239)
- [Auto-Encoding Variational Bayes (Kingma and Welling, 2013)](https://arxiv.org/abs/1312.6114)
- [Generative Adversarial Networks (Goodfellow et al., 2014)](https://arxiv.org/abs/1406.2661)
- [Hugging Face Diffusers documentation](https://huggingface.co/docs/diffusers/index)
