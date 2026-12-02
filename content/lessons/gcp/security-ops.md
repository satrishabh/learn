**Baseline:** Google Cloud IAM and Workload Identity Federation, Organization Policy, Secret Manager, Cloud Audit Logs and Cloud Billing budgets with the current gcloud CLI; GitHub Actions with `google-github-actions/auth@v3`. **Prerequisites:** the *Projects and IAM* lesson (service accounts and allow policies) and the other GCP lessons.

## What you will learn
You will set guardrails with organisation policies, let a GitHub Actions pipeline reach Google Cloud without a key file, keep secrets in Secret Manager, and learn which logs and budgets show what happened and what it cost.

## Guardrails: organisation policies
IAM says who may do something. An **organisation policy** limits what can be done at all, whoever asks. Each policy sets a **constraint** on an organisation, folder or project, and projects inherit it. Useful constraints:

| Constraint | Effect |
|---|---|
| `iam.managed.disableServiceAccountKeyCreation` | Nobody can download service account keys |
| `iam.allowedPolicyMemberDomains` | IAM can grant roles only to identities from your domains |
| `gcp.resourceLocations` | Resources can be created only in approved regions |
| `compute.vmExternalIpAccess` | Only listed VMs may have external IP addresses |
| `storage.uniformBucketLevelAccess` | Buckets use IAM only, not per-object ACLs |

Organisations created on or after 3 May 2024 are **secure by default**: Google enforces a baseline set, including the first two constraints above. That is why creating a service account key often fails in a new organisation. The fix is federation, not an exception. Against data exfiltration, **VPC Service Controls** puts a perimeter around services such as Cloud Storage and BigQuery, so even a valid credential can't copy data out of it.

## Keyless CI with Workload Identity Federation
A key file in a CI secret is a long-lived password. **Workload Identity Federation** replaces it. GitHub gives each job a short-lived OIDC token. Google's Security Token Service checks it against a **provider** in a **workload identity pool**, and returns short-lived Google credentials.

Rules that keep it safe:
- Always set an **attribute condition** on the provider, so that only tokens from your GitHub organisation get in. Google requires one for GitHub.
- Prefer the numeric claims (`repository_owner_id`, `repository_id`) to names. A deleted organisation's name can be registered again by someone else.
- Grant roles to a **principalSet** narrowed by attribute, such as one repository, on the exact resource. The principal URL uses the project **number**, not the project ID.
- The workflow needs `permissions: id-token: write`, or GitHub issues no token.

## Secrets, logs and budgets
- **Secret Manager** stores versioned secrets. Grant `roles/secretmanager.secretAccessor` on one secret, not the whole project, and read the `latest` version at start-up. Use **Cloud KMS** when you must control the encryption keys yourself (CMEK).
- **Cloud Audit Logs** answer "who did what". Admin Activity, System Event and Policy Denied logs are always written. Data Access logs are off by default, except for BigQuery; turn them on for sensitive data, knowing they add log volume and cost. The `_Required` log bucket keeps Admin Activity logs for 400 days; the `_Default` bucket keeps other logs for 30 days unless you change it. Route logs you must keep longer to a **log sink**.
- A **budget** on the billing account alerts at thresholds; it does not cap spending. Send budget notifications to a **Pub/Sub topic**, and a function subscribed to it can act, for example by scaling a dev service to zero.

## Worked example
This walkthrough lets one repository's workflow read one secret, with no key file. Run it with an account that can manage IAM in the project.

```bash
PROJECT_ID=<project-id>
REPO=<github-org>/<repo>                  # for example my-org/sarvaikam
ORG_ID=<numeric-github-org-id>            # from https://api.github.com/orgs/<github-org>
PROJECT_NUMBER=$(gcloud projects describe "$PROJECT_ID" --format="value(projectNumber)")
gcloud services enable sts.googleapis.com iamcredentials.googleapis.com \
  secretmanager.googleapis.com --project="$PROJECT_ID"
gcloud iam workload-identity-pools create github --project="$PROJECT_ID" \
  --location=global --display-name="GitHub Actions"
gcloud iam workload-identity-pools providers create-oidc sarvaikam-repo \
  --project="$PROJECT_ID" --location=global --workload-identity-pool=github \
  --issuer-uri="https://token.actions.githubusercontent.com" \
  --attribute-mapping="google.subject=assertion.sub,attribute.repository=assertion.repository,attribute.repository_owner_id=assertion.repository_owner_id" \
  --attribute-condition="assertion.repository_owner_id == '$ORG_ID'"
printf '%s' '<database-url>' | gcloud secrets create content-service-db-url \
  --data-file=- --project="$PROJECT_ID"
gcloud secrets add-iam-policy-binding content-service-db-url --project="$PROJECT_ID" \
  --role=roles/secretmanager.secretAccessor \
  --member="principalSet://iam.googleapis.com/projects/$PROJECT_NUMBER/locations/global/workloadIdentityPools/github/attribute.repository/$REPO"
gcloud iam workload-identity-pools providers describe sarvaikam-repo --project="$PROJECT_ID" \
  --location=global --workload-identity-pool=github --format="value(name)"
gcloud org-policies describe iam.managed.disableServiceAccountKeyCreation \
  --effective --project="$PROJECT_ID"
```

The `describe` command prints the provider's full name, `projects/<number>/locations/global/workloadIdentityPools/github/providers/sarvaikam-repo`. Save it as the repository variable `GCP_WIF_PROVIDER`, and the project ID as `GCP_PROJECT_ID`. The last command shows whether key creation is blocked for this project. Then add `.github/workflows/smoke.yml`:

```yaml
name: gcp-smoke
on:
  push:
    branches: [main]
permissions:
  contents: read
  id-token: write          # lets the job request a GitHub OIDC token
jobs:
  smoke:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - uses: google-github-actions/auth@v3
        with:
          project_id: ${{ vars.GCP_PROJECT_ID }}
          workload_identity_provider: ${{ vars.GCP_WIF_PROVIDER }}
      - uses: google-github-actions/setup-gcloud@v3
      - name: Read the secret without printing it
        run: |
          gcloud secrets versions access latest --secret=content-service-db-url > /dev/null
          echo "secret is readable"
```

A push to `main` ends with `secret is readable`. A workflow in another repository of your organisation passes the attribute condition, but is refused access to the secret, because the role was granted to this repository only. Pools, providers and one secret cost little or nothing. Clean up with `gcloud secrets delete content-service-db-url` and `gcloud iam workload-identity-pools delete github --location=global`.

## Practice and self-review
1. Remove `id-token: write` from the workflow. Which step fails, and why?
2. Why does the condition use `repository_owner_id` while the role binding uses `repository`?
3. A developer asks for a service account key to run a script on a laptop. What do you offer instead?
4. Who deleted a Cloud Storage bucket last month? Which audit log type answers that, and is it on by default?

## References
- [Workload Identity Federation with deployment pipelines](https://docs.cloud.google.com/iam/docs/workload-identity-federation-with-deployment-pipelines)
- [Organisation policy constraints](https://docs.cloud.google.com/resource-manager/docs/organization-policy/org-policy-constraints)
- [Cloud Audit Logs overview](https://docs.cloud.google.com/logging/docs/audit)
- [google-github-actions/auth](https://github.com/google-github-actions/auth)
