## Helm or Kustomize

- **Helm**: templating + packaging + release history. Great for distributing apps to others
- **Kustomize**: template-free overlays built into `kubectl`. Great for your own apps across environments

```text
deploy/k8s/            # base manifests
overlays/
  dev/kustomization.yaml    # replicas: 1, small resources
  prod/kustomization.yaml   # replicas: 3, HPA, real image tags
```

```yaml
# overlays/prod/kustomization.yaml
resources: [../../deploy/k8s]
replicas:
  - { name: content-service, count: 3 }
images:
  - { name: sarvaikam/content-service, newName: 123.dkr.ecr.us-east-1.amazonaws.com/sarvaikam/content-service, newTag: 1a2b3c }
```

## Using both

Many teams use both: Helm for third-party charts, Kustomize for their own services.