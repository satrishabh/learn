# Learn GitOps (self-hosted, no Kubernetes)

Learn runs as one Docker Compose stack. A GitOps tool that you host deploys it from this repo. It does not depend on
AIO or the AKS cluster. The one outside dependency is sign-in, through the User Profile Manager at profile.sarvaikam.com.

| Path | What |
|---|---|
| `compose.yaml` | The stack: `app` (the all-in-one image, pinned by digest) and `db` (Postgres 18, private network only) |
| `.env.example` | Every variable the stack needs. Enter the values in the tool, never in git |
| `db-init/10-learn-roles.sh` | Runs on the first start of an empty database. Creates the same roles, schemas and `search_path` as the cluster database |
| `scripts/export-from-cluster.ps1` | One-time: dumps Learn's schemas from the cluster Postgres (read-only there) |
| `scripts/restore.sh` | One-time: loads those dumps into the stack's database on the host |
| `../.github/workflows/release.yml` | After CI passes on `main`: build, push `ghcr.io/satrishabh/learn`, commit the new digest into `compose.yaml` |

How a change reaches production:
1. You merge to `main`.
2. CI runs, then the release workflow pins the new image in `compose.yaml`.
3. The tool sees that commit and redeploys.

To roll back, revert the "deploy:" commit.

## Host

- About 4 GB RAM. The app uses about 450 MB idle and is capped at 2 GB; Postgres is capped at 512 MB. Leave the rest for the tool itself (Coolify, for example, wants about 2 GB).
- Docker with Compose v2. Ports 80 and 443 open for the tool's proxy.

## Tool setup (any compose-based tool)

1. **Source:** this repo, branch `main`, compose file `gitops/compose.yaml`. Turn on auto-deploy on push (webhook or
   polling).
2. **Registry:** if the GHCR package is private, add a registry login for `ghcr.io`. Use a GitHub token with
   `read:packages`. The first pin is the cluster's `ghcr.io/satrishabh/sarvaikam` image; later pins are
   `ghcr.io/satrishabh/learn`. One token covers both.
3. **Environment:** every variable in `.env.example`.
4. **Domain:** `learn.sarvaikam.com` → service `app`, port `8080`, HTTPS with Let's Encrypt. Use a temporary domain
   until the cutover.
5. **Volumes:** keep the named volume `learn-db` and back it up. The tool's scheduled database backup, or a nightly
   `pg_dump`, is enough.

Tool notes:
- **Coolify / Dokploy:** "Docker Compose" from a Git repo. The relative `./db-init` mount works as is.
- **Portainer:** use a Git stack, and turn on "relative path volumes" for the `./db-init` mount.

## Secrets

- **The four new values** (`DB_ADMIN_PASSWORD`, `LEARN_DB_PASSWORD`, `REELS_DB_PASSWORD` and `JWT_SECRET`) should be
  random, for example `openssl rand -base64 32`.
- **The two Profile Manager client secrets** must be the live ones. They aren't written anywhere in this repo. Print
  them on your own terminal and paste them into the tool:

  ```powershell
  $s = kubectl -n dev get secret sarvaikam-profile-runtime -o json | ConvertFrom-Json
  foreach ($k in 'PROFILE_API_CLIENT_SECRET','PROFILE_REGISTRATION_CLIENT_SECRET') { "$k=" + [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($s.data.$k)) }
  ```

## Cutover from the cluster

The cluster release (`sarvaikam` in namespace `dev`) keeps serving until the DNS switch.

1. **Rehearsal:** deploy the stack on a temporary domain.
   - Run `export-from-cluster.ps1`, then stop `app` in the tool, run `restore.sh` and start `app`.
   - Check sign-in, a lesson, progress and the admin pages on the temporary domain.
   - The Profile Manager client must allow the temporary domain's redirect URI. If you don't want to add it, test
     everything except sign-in there.
2. **Final copy:** about 5 minutes of downtime.
   - Stop writes on the cluster: `kubectl -n dev scale deploy/sarvaikam --replicas=0`. Its Argo CD app has no auto-sync, so this holds.
   - Run the export again, stop `app`, restore and start `app`.
3. **DNS:**
   - Point `learn.sarvaikam.com` at the host. Use a low TTL beforehand.
   - Then switch the tool's domain from the temporary one to `learn.sarvaikam.com`.
   - The redirect URI and the CORS origin don't change, because the domain is the same.
4. **Rollback:**
   - DNS back to the cluster ingress (52.140.55.184).
   - `kubectl -n dev scale deploy/sarvaikam --replicas=1`.
   - Anything written on the host after step 2 stays on the host.
5. **Retire the cluster release** after a few stable days:
   - In the AIO portal, delete the `sarvaikam` project. That cascade-deletes its Argo CD apps and the workload, which
     is what you want by then.
   - Remove the `learn.sarvaikam.com` rule from the shared Ingress `dev/native-applications`. It also serves profile and
     blog, so remove only that rule.
   - Drop the `sarvaikam` and `sarvaikam_reels` schemas from the cluster database once you no longer need them for
     rollback.

Delete the dump files after the restore. They contain learners' accounts.
