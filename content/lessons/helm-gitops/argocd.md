## GitOps with Argo CD

**GitOps**: Git is the single source of truth; an in-cluster agent continuously makes the cluster match Git.

```bash
kubectl create namespace argocd
kubectl apply -n argocd -f https://raw.githubusercontent.com/argoproj/argo-cd/stable/manifests/install.yaml
```

```yaml
apiVersion: argoproj.io/v1alpha1
kind: Application
metadata: { name: sarvaikam, namespace: argocd }
spec:
  project: default
  source:
    repoURL: https://github.com/you/sarvaikam
    path: overlays/prod
    targetRevision: main
  destination: { server: https://kubernetes.default.svc, namespace: sarvaikam }
  syncPolicy:
    automated: { prune: true, selfHeal: true }
```

## Why GitOps helps

Benefits: full audit trail in Git, easy rollback (`git revert`), drift is auto-corrected, and CI never needs cluster credentials. **Flux** is the main alternative.