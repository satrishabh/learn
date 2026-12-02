**Baseline:** GitHub Actions with `actions/checkout@v7`, `docker/setup-buildx-action` v4, `docker/build-push-action` v7, `aquasecurity/trivy-action` 0.36 (Trivy 0.70), `aws-actions/configure-aws-credentials` v6, `aws-actions/amazon-ecr-login` v2, and actionlint 1.7. **Prerequisites:** the *First workflow* lesson, and *Multi-stage builds and small images* from the Docker topic.

## What you will learn
You will add the "build once" stage to the pipeline: build a service's container image, scan it, and push
exactly the image you scanned to Amazon ECR, tagged with the commit SHA. You will log in to AWS without storing
any access keys, and learn which steps must never run for a pull request.

## Build once, tag by commit
The image is the artefact that every later stage tests and deploys. Build it **once** per commit and promote
that same image from staging to production. A rebuild later is a different artefact, with whatever base image
and packages were current that day.

- **Tag with the commit SHA**, `content-service:${{ github.sha }}`. You can always trace an image back to its
  code, and the *Deployment strategies* lesson deploys exactly this tag.
- **Never deploy `latest`.** It moves with every push, so two pods can run different code under one name.
- **Turn on tag immutability** in the ECR repository, so nobody can push a different image under an existing tag.
- **Cache layers** between runs with `cache-from: type=gha` and `cache-to: type=gha,mode=max`. BuildKit then
  rebuilds only the layers whose inputs changed.

## Scan before you push
A vulnerable image in the registry is one deploy away from production. So scan it **before** it gets there:

1. `docker/build-push-action` with `load: true` builds the image into the runner's own Docker. Nothing leaves
   the runner yet. `load` handles a single-platform build, which is what a default runner produces.
2. Trivy scans that local image. `exit-code: '1'` with `severity: CRITICAL,HIGH` fails the step, and so the job,
   on serious findings. `ignore-unfixed: true` skips findings with no fixed version yet, which you can't act on
   today. Decide that rule as a team, and write down every exception in a `.trivyignore` file with a reason.
3. Only then does `docker push` send that exact image to the registry.

A pushed image doesn't stay clean: new CVEs are published every day. Rescan the images you run on a schedule,
as the Docker security lesson explains.

## Keyless login with OIDC
Long-lived AWS access keys stored as repository secrets leak, and nobody remembers to rotate them. Instead,
`permissions: id-token: write` lets a job ask GitHub for a short-lived **OIDC token**. AWS STS trades it for
temporary credentials of an IAM role, which last one hour by default.

The IAM role's trust policy decides which workflows may use it. Restrict it to your repository **and** branch:

```json
{
  "Effect": "Allow",
  "Principal": { "Federated": "arn:aws:iam::123456789012:oidc-provider/token.actions.githubusercontent.com" },
  "Action": "sts:AssumeRoleWithWebIdentity",
  "Condition": {
    "StringEquals": {
      "token.actions.githubusercontent.com:aud": "sts.amazonaws.com",
      "token.actions.githubusercontent.com:sub": "repo:my-org/sarvaikam:ref:refs/heads/main"
    }
  }
}
```

A trust policy that checks only the audience lets **any** GitHub repository assume your role. Azure
(`azure/login`) and Google Cloud (`google-github-actions/auth`) use the same pattern.

Pull requests build and scan, but never push or log in. Workflows triggered by pull requests from forks get no
secrets and a read-only token anyway, and an unreviewed branch shouldn't be able to publish an image.

## Worked example
Save as `.github/workflows/image.yml`. Third-party actions are pinned to a full commit SHA, with the version in
a comment, as the *First workflow* lesson advises.

```yaml
name: image

on:
  pull_request:
  push:
    branches: [main]

permissions:
  contents: read

jobs:
  content-service:
    runs-on: ubuntu-latest
    timeout-minutes: 20
    permissions:
      contents: read
      id-token: write # lets this job request an OIDC token for AWS
    env:
      IMAGE: sarvaikam/content-service
    steps:
      - uses: actions/checkout@v7

      - uses: docker/setup-buildx-action@f87e5991a6d7451dcb8d9637bfbc97413f497069 # v4.4.1

      - name: Build into the runner's Docker, don't push yet
        uses: docker/build-push-action@c3c9e263c25d99ce0380d002d59b67737d91b0dc # v7.4.0
        with:
          context: services/content-service
          load: true
          tags: ${{ env.IMAGE }}:${{ github.sha }}
          cache-from: type=gha
          cache-to: type=gha,mode=max

      - name: Scan, and fail on fixable critical or high findings
        uses: aquasecurity/trivy-action@ed142fd0673e97e23eac54620cfb913e5ce36c25 # v0.36.0
        with:
          image-ref: ${{ env.IMAGE }}:${{ github.sha }}
          exit-code: '1'
          severity: CRITICAL,HIGH
          ignore-unfixed: true

      - name: Log in to AWS with OIDC
        if: github.event_name == 'push'
        uses: aws-actions/configure-aws-credentials@dc15517bef6b1d2dbba9c6871a971c61ecfbc08e # v6.3.2
        with:
          role-to-assume: arn:aws:iam::123456789012:role/gha-ecr-push
          aws-region: eu-west-2

      - name: Log in to Amazon ECR
        if: github.event_name == 'push'
        id: ecr
        uses: aws-actions/amazon-ecr-login@7290e214a610b32bc0eef81748948b6d466a8783 # v2.2.0

      - name: Push the image that was scanned
        if: github.event_name == 'push'
        env:
          REGISTRY: ${{ steps.ecr.outputs.registry }}
        run: |
          docker tag "$IMAGE:$GITHUB_SHA" "$REGISTRY/$IMAGE:$GITHUB_SHA"
          docker push "$REGISTRY/$IMAGE:$GITHUB_SHA"
```

This file passes actionlint 1.7.12 with no findings. Running it needs an AWS account with an ECR repository
named `sarvaikam/content-service`, the GitHub OIDC provider and the IAM role above, so treat it as a
walkthrough:

1. On a pull request, the job builds and scans. The three AWS steps show as skipped, and nothing is pushed.
2. After a merge to `main`, the same steps run, then the job assumes the role, logs in to ECR and pushes
   `<account>.dkr.ecr.eu-west-2.amazonaws.com/sarvaikam/content-service:<sha>`.
3. If Trivy finds a fixable critical or high vulnerability, its step fails, every later step is skipped, and
   the registry never sees the image. The scan table in the step's log names each package and its fixed version.

Notes on the choices:

- The `docker tag` and `docker push` lines read `$IMAGE` and `$REGISTRY` as environment variables instead of
  putting `${{ }}` expressions into the script. That habit keeps untrusted values, such as branch names, from
  being pasted into shell code.
- A SHA pin has a cost: actionlint checks the inputs of popular actions it knows by tag, such as
  `docker/build-push-action@v7`, but not of a SHA-pinned one. A misspelt `lod: true` passes the check above
  silently. Let Dependabot or Renovate propose new SHAs, and check the inputs against the action's `action.yml`.

## Practice and self-review
- Change the trust policy's `sub` to `repo:my-org/sarvaikam:*`. Which workflows could now push images?
- Remove `if: github.event_name == 'push'` from the three AWS steps and open a pull request from a fork. Which
  step fails first, and why?
- Swap the order so the image is pushed and then scanned. What could deploy the image in between?
- A scan fails on a critical CVE in the base image that has a fixed version. Where do you fix it: the
  workflow, the Dockerfile or `.trivyignore`?
- Add a second job for `progress-service`. Which lines could a matrix share, and which must differ?

## References
- [docker/build-push-action](https://github.com/docker/build-push-action)
- [aquasecurity/trivy-action](https://github.com/aquasecurity/trivy-action)
- [Configuring OpenID Connect in Amazon Web Services](https://docs.github.com/en/actions/how-tos/secure-your-work/security-harden-deployments/oidc-in-aws)
- [Amazon ECR image tag mutability](https://docs.aws.amazon.com/AmazonECR/latest/userguide/image-tag-mutability.html)
