**Baseline:** Kubernetes `apps/v1` Deployments, GitHub Actions environments and reusable workflows, `aws-actions/configure-aws-credentials@v6`, actionlint 1.7. **Prerequisites:** the *First workflow* and *Build, scan and push images* lessons, and Kubernetes Deployments.

## What you will learn
You will compare rolling, blue/green, canary and feature-flag releases, tune a Kubernetes rolling update so it
never drops capacity, gate production behind GitHub environments, and roll back automatically when a deploy fails.

## Four ways to release
| Strategy | How it works | Strength | Cost or trap |
|---|---|---|---|
| Rolling | Replace pods a few at a time (the Kubernetes default) | Simple, no extra infrastructure | Old and new versions serve traffic together for a while |
| Blue/green | Start the full new version beside the old, then switch all traffic | Instant switch back | Double capacity during the switch |
| Canary | Send a small share of traffic to the new version, then increase it | Real users test it, with a small blast radius | Needs traffic splitting and metrics to judge it |
| Feature flags | Deploy the code switched off, then turn it on per user or group | Separates *deploy* from *release* | Old flags pile up as dead code |

Every strategy except "stop everything, then start" runs two versions at once. So each release must be
**backward compatible**: the old version must work with the new database schema, and new messages must be
readable by old consumers.

Change a database in two releases, **expand then contract**. First add the new column or table and write to
both. Remove the old one only after no running version reads it. Renaming a column in one step breaks whichever
pods still run the old code.

## Rolling updates that keep capacity
A Deployment's rolling update is controlled by two numbers. Both default to 25%:

- `maxSurge`: how many extra pods may exist above `replicas` during the update.
- `maxUnavailable`: how many pods may be not ready during the update.

```yaml
spec:
  replicas: 4
  minReadySeconds: 10
  progressDeadlineSeconds: 300
  strategy:
    type: RollingUpdate
    rollingUpdate:
      maxSurge: 1          # at most 5 pods during the update
      maxUnavailable: 0    # never fewer than 4 ready pods
  template:
    spec:
      containers:
        - name: content-service
          readinessProbe:
            httpGet: { path: /api/content/actuator/health/readiness, port: 8081 }
```

The **readiness probe** is the gate. Kubernetes only counts a new pod as available once it passes, and then
removes an old one. Without a probe, a pod is "ready" as soon as its process starts, so a broken version rolls
out completely. `minReadySeconds` makes a pod stay ready for a while before it counts. If the rollout makes no
progress for `progressDeadlineSeconds` (default 600), the Deployment is marked as failed, but it is **not**
rolled back automatically. `kubectl rollout status` then exits with an error, and your pipeline must decide.

## Environments and approval gates
A GitHub **environment** (Settings > Environments) names a deployment target, such as `staging` or
`production`. A job that sets `environment:` is bound by that environment's rules:

- **Required reviewers**: up to six people or teams; one approval lets the job continue. You can stop the
  person who started the run from approving it.
- **Wait timer**, and **deployment branches and tags**, which can limit production to `main`.
- **Environment secrets and variables**. A job can't read the environment's secrets until a reviewer approves
  it. Variables with the same name in each environment let one job definition deploy anywhere.

Plans matter: on GitHub Free, Pro and Team, required reviewers and wait timers work only in public
repositories. Private repositories need GitHub Enterprise for them.

Use `concurrency` with `cancel-in-progress: false` for deploys. Two deploys never run against one environment
at once, and a running deploy is never killed halfway. A newer queued run replaces an older one that is still
waiting, so you skip straight to the latest commit.

## Worked example
A reusable workflow holds the deploy steps once. Save it as `.github/workflows/deploy-env.yml`:

```yaml
name: deploy-env

on:
  workflow_call:
    inputs:
      environment:
        required: true
        type: string

jobs:
  deploy:
    runs-on: ubuntu-latest
    timeout-minutes: 20
    environment:
      name: ${{ inputs.environment }}
      url: ${{ vars.BASE_URL }}
    concurrency:
      group: deploy-${{ inputs.environment }}
      cancel-in-progress: false
    env:
      IMAGE: ${{ vars.REGISTRY }}/sarvaikam/content-service:${{ github.sha }}
    steps:
      - uses: aws-actions/configure-aws-credentials@v6
        with:
          role-to-assume: ${{ vars.DEPLOY_ROLE_ARN }}
          aws-region: ${{ vars.AWS_REGION }}
      - run: aws eks update-kubeconfig --name "${{ vars.CLUSTER_NAME }}"
      - run: kubectl -n sarvaikam set image deployment/content-service content-service="$IMAGE"
      - id: rollout
        run: kubectl -n sarvaikam rollout status deployment/content-service --timeout=5m
      - id: smoke
        run: curl --fail --silent --show-error --retry 5 --retry-all-errors "${{ vars.BASE_URL }}/health"
      - name: Roll back
        if: failure() && (steps.rollout.outcome == 'failure' || steps.smoke.outcome == 'failure')
        run: kubectl -n sarvaikam rollout undo deployment/content-service
```

The caller, `.github/workflows/deploy.yml`, promotes the same image from staging to production:

```yaml
name: deploy

on:
  push:
    branches: [main]

permissions:
  contents: read
  id-token: write   # lets the job request an OIDC token for AWS

jobs:
  staging:
    uses: ./.github/workflows/deploy-env.yml
    with:
      environment: staging

  production:
    needs: staging
    uses: ./.github/workflows/deploy-env.yml
    with:
      environment: production
```

Both files pass actionlint 1.7.12. Running them needs an EKS cluster, an IAM role trusted for GitHub's OIDC
provider, and the image from the previous lesson, so treat this as a walkthrough:

1. Create `staging` and `production` environments. Give each the variables `BASE_URL`, `REGISTRY`,
   `DEPLOY_ROLE_ARN`, `AWS_REGION` and `CLUSTER_NAME`. Add required reviewers to `production`.
2. Merge to `main`. The staging job deploys, waits for the rollout and runs the smoke test.
3. The production job then shows as waiting, and does not start until a reviewer approves it.

The rollback condition is deliberate. A plain `if: failure()` would also run when, say, AWS login fails. Then
`rollout undo` would replace the healthy current version with the one before it. Here it only runs when the new
version was actually rolled out and then failed.

This is a **push** deploy: CI holds cluster credentials. The *GitOps with Argo CD* lesson turns it round, so
that CI only commits the new tag to Git and the cluster pulls it.

## Practice and self-review
- With `replicas: 4`, `maxSurge: 1` and `maxUnavailable: 0`, how many pods exist at most, and how many are
  ready at least, during an update? What changes with the defaults?
- You need to rename the `title` column to `name`. Plan the releases so that a rolling update never breaks.
- Why does production get approval before the job starts, rather than a manual step inside it?
- The smoke test fails in staging. Trace exactly which steps run, and what the production job does.
- Your repository is private on GitHub Team. What can you use instead of required reviewers?

## References
- [Kubernetes Deployments: rolling updates and rollbacks](https://kubernetes.io/docs/concepts/workloads/controllers/deployment/)
- [Deployments and environments](https://docs.github.com/en/actions/reference/workflows-and-actions/deployments-and-environments)
- [Reusing workflows](https://docs.github.com/en/actions/how-tos/reuse-automations/reuse-workflows)
