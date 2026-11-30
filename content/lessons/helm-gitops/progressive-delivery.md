## Progressive delivery with Argo Rollouts

Argo Rollouts replaces a Deployment with a **Rollout** that supports canary and blue/green with automated analysis.

```yaml
strategy:
  canary:
    steps:
      - setWeight: 10
      - pause: { duration: 5m }
      - analysis:
          templates: [{ templateName: success-rate }]
      - setWeight: 50
      - pause: { duration: 10m }
```

## Automated analysis

The analysis template queries Prometheus; if the error rate rises, the rollout aborts and traffic returns to the stable version automatically.