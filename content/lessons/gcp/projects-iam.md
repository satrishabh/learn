**Baseline:** Google Cloud as documented in December 2026; the current gcloud CLI. **Prerequisites:** A terminal, the gcloud CLI installed, and a Google Cloud project with billing enabled.

## What you will learn
How organizations, folders and projects nest, how IAM allow policies bind principals to roles, and why workloads should use service accounts without key files.

## The resource hierarchy
Google Cloud organizes resources as: **organization** > **folders** > **projects** > **resources**.

A **project** is where resources live, APIs are enabled and billing is attached. It has three identifiers: a display name you can change, a **project ID** that is globally unique and permanent, and a numeric **project number**. Deleting a project stops everything in it. You can restore it within 30 days.

## IAM: principals, roles and allow policies
Every resource can have an **allow policy**: a list of bindings, each granting one **role** to some **principals**. Principals look like `user:ana@example.com`, `group:devs@example.com` or `serviceAccount:<name>@<project-id>.iam.gserviceaccount.com`.

A policy set on a folder is inherited by every project and resource below it. A child cannot take away a role granted higher up. Separate deny policies exist for that.

There are three kinds of role:

- **Basic** roles (Owner, Editor, Viewer) cover nearly every service. They are too broad for production.
- **Predefined** roles, such as `roles/storage.objectViewer`, cover one job in one service.
- **Custom** roles list exact permissions when no predefined role fits.

## Service accounts
A **service account** is an identity for a workload. Attach one to a VM or Cloud Run service, and the client libraries find its credentials automatically through **Application Default Credentials**. On your laptop, `gcloud auth application-default login` plays the same role.

Avoid downloaded key files. They are long-lived secrets, and many organizations block them. On GKE, use Workload Identity Federation for GKE instead.

## Worked example
```bash
gcloud init
gcloud config set project <project-id>
gcloud iam service-accounts create lesson-reader --display-name="Lesson reader"
gcloud projects add-iam-policy-binding <project-id> \
  --member="serviceAccount:lesson-reader@<project-id>.iam.gserviceaccount.com" \
  --role="roles/storage.objectViewer"
gcloud projects get-iam-policy <project-id> \
  --flatten="bindings[].members" \
  --filter="bindings.members:lesson-reader" \
  --format="table(bindings.role)"
```

A new service account can take 60 seconds or more to become visible, so if the binding fails with a "does not exist" error, wait and retry. The last command prints `ROLE` and `roles/storage.objectViewer`. If the project already has conditional bindings, the CLI asks about a condition; add `--condition=None`. Service accounts and IAM are free. Clean up with `gcloud projects remove-iam-policy-binding` using the same member and role, then `gcloud iam service-accounts delete lesson-reader@<project-id>.iam.gserviceaccount.com`.

## Practice and self-review
1. Grant the same role on a folder instead. Which projects does it reach?
2. Find a predefined role that can deploy Cloud Run services but not change IAM.
3. Explain why `roles/editor` on a CI service account is risky.

## References
- [IAM overview](https://cloud.google.com/iam/docs/overview)
- [Resource hierarchy](https://cloud.google.com/resource-manager/docs/cloud-platform-resource-hierarchy)
- [Service accounts overview](https://cloud.google.com/iam/docs/service-account-overview)
