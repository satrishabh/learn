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
| 1 | you | Pick the tool (Coolify, Dokploy, Komodo, Portainer) and the host (≥ 4 GB RAM); tell me its address | answer here |
| 2 | you | `gh auth login` on this PC: run `! D:\2026\.tools-bin\gh\bin\gh.exe auth login` in the Claude prompt | `gh auth status` OK |
| 3 | you | Repo name (`satrishabh/learn`?) and private or public | answer here |
| 4 | Claude | `npm ci`, `npm run test:learning` and `npm run build`; `git init`; first commit; `gh repo create`; push | CI green |
| 5 | Claude | Run the release workflow once (`workflow_dispatch`) | a `deploy:` commit pins `ghcr.io/satrishabh/learn@sha256:…` |
| 6 | you | Install the tool on the host; connect the repo (`gitops/compose.yaml`, auto-deploy); GHCR registry login; enter the env values; temporary domain | stack up, `/ready` 200 |
| 7 | Claude + you | Rehearsal: export → restore → check sign-in, lessons, progress and admin on the temporary domain | checks pass |
| 8 | you (Claude runs the commands) | Final copy + DNS switch of learn.sarvaikam.com, about 5 minutes of downtime | site serves from the host |
| 9 | you | After a few stable days: delete the `sarvaikam` project in the AIO portal; remove the learn rule from `dev/native-applications` | cluster release gone |
| 10 | Claude | Remove `frontend/`, `services/` etc. from the sarvaikam repo, keeping `website/`. Remove `apps/sarvaikam/` from aio-gitops. Optional: remove `deploy/k8s` and `infra/terraform` here | PRs merged |

## Rollback

Until step 9: point DNS back at the cluster ingress (52.140.55.184) and run
`kubectl -n dev scale deploy/sarvaikam --replicas=1`.
