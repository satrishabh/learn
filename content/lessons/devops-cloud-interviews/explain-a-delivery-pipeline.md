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
  back by reverting the commit in Git. A manual change to the cluster leaves Git saying otherwise, and the
  controller may undo it: Flux corrects drift on every reconcile, and Argo CD does when self-heal is turned on (it
  is off by default).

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

## Interview questions

These answers were checked with actionlint 1.7.12, hadolint 2.15.1, the GitHub API (4 December 2026) and
PostgreSQL 19.0 through PGlite 0.6.1.

**Q: What's wrong with `run: echo "Checking ${{ github.event.pull_request.title }}"`?**
Script injection. The expression is pasted into the shell script before it runs, so a pull request titled with a
`"` and a command runs that command in your CI job, with its secrets and token. actionlint reported
`"github.event.pull_request.title" is potentially untrusted. avoid using it directly in inline scripts`. Pass it
through `env:` (`TITLE: ${{ github.event.pull_request.title }}`) and use `"$TITLE"` in the script, where the
shell treats it as data.

**Q: What does a GitHub Actions job need in order to use OIDC instead of stored cloud keys?**
The `id-token: write` permission, so it can request a short-lived token, plus a trust policy in the cloud account
that accepts tokens only for your repository, branch or environment. Spelling matters: a workflow with
`id_token: write` failed actionlint with `unknown permission scope "id_token"`, so lint workflows in the pull
request stage, before the job ever runs. Set `permissions:` explicitly and as narrowly as possible.

**Q: Is `uses: actions/checkout@v7` as fixed as an image digest?**
No. `v7` is a tag, and its owner moves it to each new 7.x release: today `v7` and `v7.0.1` both resolved to commit
`3d3c42e5aac5ba805825da76410c181273ba90b1`, but `v7` will move with the next release. It's the image-tag problem
again. Pin third-party actions to the full commit SHA, with the version in a comment, and let a bot such as
Dependabot propose updates.

**Q: What should a pipeline flag in `FROM node:latest`?**
hadolint reported `DL3007 warning: Using latest is prone to errors if the image will ever update`, and for
`apt-get install -y curl` it reported unpinned versions (DL3008), the missing `--no-install-recommends` (DL3015) and
apt lists left in the image (DL3009). `latest` makes two builds of the same commit differ, which breaks "build
once, promote by digest" before it starts. Pin the base image to a version, and ideally to a digest.

**Q: The new release needs a `NOT NULL` column. Why not add it in one migration?**
On a table with rows, `ADD COLUMN email text NOT NULL` failed with `column "email" of relation "users" contains
null values`. Even when it can be added, the old version still running during the rollout doesn't write it. Expand
first: add the column as nullable (the old code's `INSERT` kept working), deploy code that writes it, backfill,
and add the `NOT NULL` constraint in a later release. A column with a constant `DEFAULT` also kept the old
`INSERT` working, and filled `plan` with `free`.

**Q: Is renaming a column safe during a rolling deploy?**
No. After `RENAME COLUMN name TO full_name`, the old code's `SELECT id, name` failed with `column "name" does not
exist`, so every old pod breaks the moment the migration runs, and a rollback breaks the new pods too. Do it as
expand and contract: add `full_name`, write both, backfill, switch reads, and drop `name` only once no running
version uses it.

## Practise it

**Practice:** Draw the pipeline for a small web service on one page. Mark where tests run, where the artifact is
built and its digest recorded, which identity each stage uses, the gates between stages, and how you would roll
back. Then explain it aloud in three minutes, including one change you would make to a pipeline you have used.

## References
- [Deployments: rolling updates and rollback (Kubernetes)](https://kubernetes.io/docs/concepts/workloads/controllers/deployment/)
- [OpenID Connect in GitHub Actions](https://docs.github.com/en/actions/concepts/security/openid-connect)
- [SLSA specification v1.0](https://slsa.dev/spec/v1.0/)
- [`docker image pull`: pull by digest](https://docs.docker.com/reference/cli/docker/image/pull/)
