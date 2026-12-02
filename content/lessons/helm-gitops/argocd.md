**Baseline:** Argo CD 3.6 (the `argoproj.io/v1alpha1` Application API), Kustomize overlays from the previous lesson, and a Kubernetes cluster you can install into (kind or minikube is enough). **Prerequisites:** the *Helm charts* and *Helm vs Kustomize* lessons, and the deploy workflow in *Deployment strategies and environments*.

## What you will learn
You will learn what makes a deployment "GitOps", install Argo CD, describe an application declaratively, and see
how automated sync, pruning and self-heal behave, including the traps.

## Push versus pull
In the *Deployment strategies* lesson, CI ran `kubectl set image`. That is a **push** deploy: the pipeline holds
cluster credentials, and the cluster's real state is whatever the last command left behind.

**GitOps** turns this round. Its core principles (from the OpenGitOps project) are that the desired state is
**declarative**, **versioned** in Git, **pulled** automatically by an agent, and **continuously reconciled**. In
practice:

- CI builds and pushes the image, then commits the new tag to a deployment repository, for example with
  `kustomize edit set image` in `deploy/overlays/prod`. CI never talks to the cluster.
- An agent **inside** the cluster, here Argo CD, watches that repository and applies what it finds.
- Every change to production is a Git commit, with an author, a review and a message. Rolling back is
  `git revert`.

Keep application code and deployment config in separate repositories, or at least separate paths. Otherwise
every config commit can trigger CI, which commits again, in a loop.

## Install and look around
```bash
kubectl create namespace argocd
kubectl apply -n argocd --server-side --force-conflicts \
  -f https://raw.githubusercontent.com/argoproj/argo-cd/stable/manifests/install.yaml
kubectl port-forward svc/argocd-server -n argocd 8080:443
argocd admin initial-password -n argocd
argocd login localhost:8080
```

`--server-side` is needed: some Argo CD CRDs are too large for client-side `kubectl apply`, which stores the
whole object in an annotation. For production, replace `stable` with a pinned version tag. Log in as `admin`
with the generated password, change it, then delete the `argocd-initial-admin-secret` Secret.

## Sync, prune and self-heal
Argo CD compares the **desired state** (rendered from Git) with the **live state** in the cluster. An application
is `Synced` or `OutOfSync`, and separately `Healthy`, `Progressing` or `Degraded`.

- Without an automated policy, Argo CD only reports differences; someone runs `argocd app sync`.
- `automated` syncs whenever Git changes. Argo CD checks Git about every three minutes by default (120 seconds
  plus up to 60 seconds of jitter). A Git webhook makes it immediate.
- `prune: true` deletes objects that you removed from Git. It is **off** by default, so deleted manifests leave
  orphans running in the cluster.
- `selfHeal: true` reverts changes made directly in the cluster. It is also **off** by default. With it on, a
  hand-made `kubectl edit` in production is undone within seconds. That's the point, but warn your on-call team.

Two traps. You can't run `argocd app rollback` on an application with automated sync; revert in Git instead.
And a HorizontalPodAutoscaler fights self-heal if Git also sets `replicas`. Remove `replicas` from Git for
autoscaled workloads, or tell Argo CD to ignore that field.

## Worked example
Save this as `content-service-prod.yaml`. It deploys the production overlay from the *Helm vs Kustomize*
lesson. Argo CD detects the `kustomization.yaml` and renders it with Kustomize; a Helm chart path works the
same way.

```yaml
apiVersion: argoproj.io/v1alpha1
kind: Application
metadata:
  name: content-service-prod
  namespace: argocd
  finalizers:
    - resources-finalizer.argocd.argoproj.io   # deleting the app deletes its resources
spec:
  project: default
  source:
    repoURL: https://github.com/<your-org>/sarvaikam-deploy.git
    targetRevision: main
    path: deploy/overlays/prod
  destination:
    server: https://kubernetes.default.svc
    namespace: sarvaikam
  syncPolicy:
    automated:
      prune: true
      selfHeal: true
    syncOptions:
      - CreateNamespace=true
    retry:
      limit: 3
      backoff: { duration: 10s, factor: 2, maxDuration: 3m }
```

Every field here is checked against the Application CRD schema from Argo CD v3.6.4. You need a cluster and
your own repository to run it, so this is a walkthrough:

1. `kubectl apply -n argocd -f content-service-prod.yaml`. The Application is itself a Kubernetes object, so
   it can live in Git too.
2. `argocd app get content-service-prod` shows the sync and health status of each object.
3. Test self-heal: `kubectl -n sarvaikam scale deployment content-service --replicas=1`. Watch
   `kubectl -n sarvaikam get deployment content-service -w`; the count returns to 3.
4. Change `newTag` in the overlay, commit and push. Within about three minutes the app goes `OutOfSync`, syncs,
   and the Deployment rolls out the new image.
5. `argocd app diff content-service-prod` shows what would change before a sync, which is useful without
   automation.

The `default` project allows any repository and namespace. For real teams, create an **AppProject** that limits
which repositories, clusters and namespaces each team's applications may use. To manage many similar
applications, such as one per service or per cluster, generate them with an **ApplicationSet**.

**Flux** is the main alternative. It has no central UI by default, and models the same ideas as several
controllers with their own resources, such as `GitRepository`, `Kustomization` and `HelmRelease`.

## Practice and self-review
- Add a ConfigMap to the base, let it sync, then delete it from Git. What happens with `prune: false`, and with
  `prune: true`?
- A colleague hot-fixes production with `kubectl set image`. With `selfHeal: true`, what happens, and what should
  they have done?
- Why must CI not commit to the same path that triggers CI?
- Write the AppProject that lets this app deploy only to the `sarvaikam` namespace from your deploy repository.
- Production is broken after a sync. Give the GitOps way to roll back, and say why `argocd app rollback` fails.

## References
- [Argo CD getting started](https://argo-cd.readthedocs.io/en/stable/getting_started/)
- [Automated sync policy](https://argo-cd.readthedocs.io/en/stable/user-guide/auto_sync/)
- [Declarative setup](https://argo-cd.readthedocs.io/en/stable/operator-manual/declarative-setup/)
- [OpenGitOps principles](https://opengitops.dev/)
