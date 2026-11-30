## Generative models

- **Autoencoders** compress input into a latent vector and reconstruct it; **VAEs** make that latent space smooth enough to sample from
- **GANs** pit a generator against a discriminator; sharp results but unstable training
- **Diffusion models** learn to reverse a gradual noising process. They power Stable Diffusion, DALL-E and many video models

```python
from diffusers import StableDiffusionPipeline
pipe = StableDiffusionPipeline.from_pretrained('stabilityai/stable-diffusion-2-1').to('cuda')
pipe('a robot teaching kubernetes, watercolor').images[0].save('out.png')
```

## Multimodal models

Modern multimodal models combine transformers with diffusion for text, image, audio and video generation.