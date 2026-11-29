# Learn: move off Kubernetes to a self-hosted GitOps tool

Updated 2026-11-30. Plan: one Docker Compose stack (`gitops/compose.yaml`), deployed from this repo by a GitOps tool
you host. It doesn't depend on AIO or AKS. **you** = needs your hands, login or decision; **Claude** = I do it once
unblocked. How-to for every step: [gitops/README.md](gitops/README.md).

The source is the Sarvaikam working tree on `wip/handover-2026-11-27` (unreviewed WIP, not `main`). The first deploy
uses the image already live in the cluster, so the WIP only reaches production through the first release build.

## Done

- [x] Repo layout: the web app at the root, the services beside it.
- [x] `gitops/`: compose stack, db-init (the cluster's roles, schemas and search_path), `.env.example`, export and
      restore scripts, cutover runbook.
- [x] `.github/workflows/release.yml`: after CI passes, build, push `ghcr.io/satrishabh/learn` and pin the digest in
      `compose.yaml`.
- [x] Tools for this PC in `D:\2026\.tools-bin`, each checksum-verified: kubectl, helm, flux, gh, MinGit, Node 24.
      They are not on PATH.
- [x] Checked live (read-only): sarvaikam-dev has no auto-sync. The issuer is the public profile.sarvaikam.com.
      Postgres is 18.7, and Learn's data is about 1 MB.

## Next

| # | Owner | Task | Done when |
|---|---|---|---|
| 1 | ✅ | Tool: **Coolify**. Keep the new build (WIP content) as the first deploy (owner, 2026-11-30) | done |
| 2 | ✅ | `gh` signed in as satrishabh | done |
| 3 | ✅ | https://github.com/satrishabh/learn (private) | done |
| 4 | ✅ | Local tests (web 39/39, auth 49/49) + build; first CI run all green | done |
| 5 | ✅ | First release: `59dbd42 deploy: learn 7361d67`, `ghcr.io/satrishabh/learn@sha256:86bfdb34…` | done |
| 6a | you | Server: address, SSH user and key (Ubuntu 22.04/24.04 or Debian 12, ≥ 2 vCPU / 4 GB, ports 22, 80, 443 and 8000 open). The old EC2 host 18.195.52.212 does not answer on SSH | answer here |
| 6b | Claude | Install Coolify (official installer) | dashboard on :8000 |
| 6c | you | Create the first Coolify admin account | signed in |
| 6d | Claude + you | Connect the repo (GitHub App or deploy key), `gitops/compose.yaml`, auto-deploy, GHCR registry login, env values, temporary domain | stack up, `/ready` 200 |
| 7 | Claude + you | Rehearsal: export → restore → check sign-in, lessons, progress and admin on the temporary domain | checks pass |
| 8 | you (Claude runs the commands) | Final copy + DNS switch of learn.sarvaikam.com, about 5 minutes of downtime | site serves from the host |
| 9 | you | After a few stable days: delete the `sarvaikam` project in the AIO portal; remove the learn rule from `dev/native-applications` | cluster release gone |
| 10 | Claude | Remove `frontend/`, `services/` etc. from the sarvaikam repo, keeping `website/`. Remove `apps/sarvaikam/` from aio-gitops. Optional: remove `deploy/k8s` and `infra/terraform` here | PRs merged |

## Rollback

Until step 9: point DNS back at the cluster ingress (52.140.55.184) and run
`kubectl -n dev scale deploy/sarvaikam --replicas=1`.
