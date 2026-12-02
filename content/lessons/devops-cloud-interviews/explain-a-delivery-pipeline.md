**Baseline:** container images deployed to Kubernetes, kubectl 1.37 and Docker Buildx for the commands;
the ideas apply to any CI/CD system. **Prerequisites:** step 1, troubleshooting from symptoms to evidence.

## What interviewers check

"Walk me through your CI/CD pipeline" is a favourite opening question. A list of tool names doesn't answer it.
Interviewers check that you can explain:

- each stage as a **check that raises confidence**, and what **stops** a bad change;
- that production runs **exactly the artifact** that passed the tests;
- how the pipeline gets **credentials** without long-lived secrets;
- how a release is **rolled out gradually**, observed and **rolled back**;
- how **database changes** stay compatible with a rollback.

## The stages and their gates

| Stage | What happens | What stops promotion |
|---|---|---|
| Pull request | Lint, unit tests, static analysis, dependency scan, review | A failing check or an unapproved review |
| Build | Build the image **once**, tag it with the commit SHA, push it, record its **digest** | A build or vulnerability-policy failure |
| Staging | Deploy that digest; run integration and smoke tests against real dependencies | A failing integration or smoke test |
| Production | Gradual rollout (canary or rolling), watched against error rate and latency | Automated analysis fails, or a person halts it |
| After release | Verify user-facing signals; keep the previous version ready | Alerts trigger a rollback |

## Build once, promote by digest

A tag such as `content-service:1.4.2` is a movable label: anyone with push rights can point it at a different
image. A digest, `content-service@sha256:...`, is the hash of the image content and cannot change. Build once,
then promote the **same digest** from staging to production. Rebuilding for each environment means production
runs something that was never tested.

Supply-chain frameworks such as SLSA add **provenance**: signed metadata recording which source and build produced
an artifact, so a deploy step can refuse images that didn't come from your pipeline.

## Credentials, migrations and rollback

- **Credentials:** avoid long-lived cloud keys stored as CI secrets. Most CI systems can use OpenID Connect (OIDC):
  the job receives a short-lived token, which the cloud provider trusts for one repository, branch or environment.
  Application secrets come from a secrets manager at run time, not from the image.
- **Migrations:** the old and new versions must both work with the schema during a rollout and a rollback. Use
  **expand and contract**: add the new column, deploy code that uses it, and drop the old one only in a later
  release.
- **Rollback:** a rollback is a redeploy of the previous digest. Practise it. With GitOps (Flux or Argo CD), roll
  back by reverting the commit in Git, because the controller will undo manual changes to the cluster.

## Weak and strong answers

**Weak:** "We use GitHub Actions. It builds, runs tests and deploys to Kubernetes with Helm."

**Strong:** "Every pull request runs lint, unit tests and a dependency scan, and needs one review. On merge, we
build the image once, tag it with the commit SHA and record the digest. Staging deploys that digest and runs
smoke tests. Production uses the same digest and rolls out to 10% of pods first. If the error rate or p99 latency
moves past its threshold over ten minutes, the rollout stops and reverts. The pipeline gets cloud access through
OIDC, so there are no stored keys. Schema changes are expand and contract, so rolling back is always safe."

## A troubleshooting walk-through

**Scenario:** users report a bug that was fixed last week. Is production running the build you think it is?

**1. Which image does the Deployment ask for, and which digest is each pod running?**

```bash
kubectl get deployment content-service -n prod \
  -o jsonpath='{.spec.template.spec.containers[0].image}{"\n"}'
kubectl get pods -n prod -l app=content-service \
  -o jsonpath='{range .items[*]}{.metadata.name}{"\t"}{.status.containerStatuses[0].imageID}{"\n"}{end}'
```

`imageID` holds the digest the node actually pulled. If pods show different digests, a rollout is incomplete, or a
mutable tag moved between pulls.

**2. Which digest does the tag point to in the registry now?**

```bash
docker buildx imagetools inspect ghcr.io/example/content-service:1.4.2
```

If that digest differs from the pods' digest, the tag was overwritten after deployment. This is why manifests should
reference digests.

**3. Compare with the previous revision, and roll back if needed.**

```bash
kubectl rollout history deployment/content-service -n prod
kubectl rollout history deployment/content-service -n prod --revision=6
kubectl rollout undo deployment/content-service -n prod --to-revision=6
kubectl rollout status deployment/content-service -n prod --timeout=5m
```

In a GitOps setup, do step 3 as a Git revert instead, and let the controller apply it.

## Traps

- **"Automated" is not the same as "safe".** Say what stops a bad release.
- **Long-lived credentials** in CI variables.
- **A rollback plan never tested**, or one blocked by a destructive migration.
- **No observation after deploy.** A green pipeline says nothing about the next hour in production.

## Practise it

**Practice:** Draw the pipeline for a small web service on one page. Mark where tests run, where the artifact is
built and its digest recorded, which identity each stage uses, the gates between stages, and how you would roll
back. Then explain it aloud in three minutes, including one change you would make to a pipeline you have used.

## References
- [Deployments: rolling updates and rollback (Kubernetes)](https://kubernetes.io/docs/concepts/workloads/controllers/deployment/)
- [OpenID Connect in GitHub Actions](https://docs.github.com/en/actions/concepts/security/openid-connect)
- [SLSA specification v1.0](https://slsa.dev/spec/v1.0/)
- [`docker image pull`: pull by digest](https://docs.docker.com/reference/cli/docker/image/pull/)
