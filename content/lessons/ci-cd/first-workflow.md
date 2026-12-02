**Baseline:** GitHub Actions on GitHub-hosted runners, with `actions/checkout@v7`, `actions/setup-node@v7`, `actions/setup-go@v7`, Node.js 24 and actionlint 1.7. **Prerequisites:** the *CI/CD concepts* lesson, a GitHub repository, and YAML basics.

## What you will learn
You will write a CI workflow that tests two services on every pull request, understand how workflows, jobs,
steps and runners fit together, and catch mistakes with actionlint before you push.

## Workflows, jobs, steps and runners
A **workflow** is a YAML file in `.github/workflows/`. GitHub reads every file there.

- `on:` lists the **events** that start the workflow. `pull_request` runs the checks for a PR (by default when
  it is opened, reopened or gets new commits). `push` with `branches: [main]` runs them again after the merge.
- A workflow holds one or more **jobs**. Each job runs on a fresh **runner**, a virtual machine chosen by
  `runs-on`. Jobs run **in parallel** unless one lists another under `needs:`.
- Because each job gets a new machine, jobs share nothing: no files, no installed tools. Each job checks out
  the code and sets up its own tools. To pass files between jobs, upload and download an artifact.
- A job is a list of **steps** that run in order on the same machine. A step either runs shell commands with
  `run:`, or calls a reusable **action** with `uses:`. If a step fails, the later steps are skipped and the job
  fails.

## Settings that save you later
- **`permissions`** sets what the job's automatic `GITHUB_TOKEN` may do. CI that only reads the code needs
  `contents: read`. Set it explicitly at the top of every workflow, so a compromised step can't push code or
  change releases.
- **`concurrency`** groups runs. With `cancel-in-progress`, a new push to a PR cancels the run for the old
  commit, which saves runner minutes. Keep runs on `main` uncancelled so every merge gets a full result.
- **`timeout-minutes`** stops a hung job early. The default is 360 minutes.
- A **matrix** runs one job definition once per value. `fail-fast` is on by default, so one failure cancels the
  other matrix jobs. Turn it off for independent services, so you see every failure in one run.
- **Pin action versions.** `@v7` is a tag the publisher can move. That's acceptable for GitHub's own actions.
  For third-party actions, pin to a full commit SHA, which can't change under you.
- **Cache dependencies** through the setup action. For a service in a subfolder, point
  `cache-dependency-path` at its lock file, or the cache key is built from the wrong file.

## Catch mistakes before you push
A typo in a workflow often fails only at run time, minutes later, or silently. For example, a misspelt
`${{ matrix.servce }}` is evaluated as an empty string, not an error. **actionlint** checks syntax, expressions,
runner labels and action inputs locally. Run on a copy of the workflow below with that typo, it reports:

```text
ci-typo.yml:32:47: property "servce" is not defined in object type {service: string} [expression]
   |
32 |           cache-dependency-path: services/${{ matrix.servce }}/package-lock.json
   |                                               ^~~~~~~~~~~~~
```

Run `actionlint` from the repository root to check every workflow. A clean run prints nothing and exits with
status 0, so it also works as a pre-commit hook or as a step in the workflow itself.

## Worked example
Save as `.github/workflows/ci.yml`. It tests the Node.js `auth-service` with a matrix that can grow, and the Go
`progress-service` in a parallel job.

```yaml
name: ci

on:
  pull_request:
  push:
    branches: [main]

permissions:
  contents: read

concurrency:
  group: ci-${{ github.ref }}
  cancel-in-progress: ${{ github.event_name == 'pull_request' }}

jobs:
  node-services:
    runs-on: ubuntu-latest
    timeout-minutes: 15
    strategy:
      fail-fast: false
      matrix:
        service: [auth-service]
    defaults:
      run:
        working-directory: services/${{ matrix.service }}
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-node@v7
        with:
          node-version: 24
          cache: npm
          cache-dependency-path: services/${{ matrix.service }}/package-lock.json
      - run: npm ci
      - run: npm test

  progress-service:
    runs-on: ubuntu-latest
    timeout-minutes: 15
    defaults:
      run:
        working-directory: services/progress-service
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-go@v7
        with:
          go-version-file: services/progress-service/go.mod
          cache-dependency-path: services/progress-service/go.sum
      - run: go vet ./...
      - run: go test -race ./...
```

This file passes actionlint 1.7.12 with no findings. To try it, push it on a branch and open a pull request.
The PR's **Checks** tab shows two jobs, `node-services (auth-service)` and `progress-service`, running at the
same time. Each step's log is there too. Notes on the choices:

- `defaults.run.working-directory` applies to `run:` steps only. Inputs to actions, such as
  `cache-dependency-path`, are always relative to the repository root.
- `npm ci` installs exactly what `package-lock.json` says and fails if it is out of date. `npm install` could
  quietly change the lock file in CI.
- `go-version-file` reads the Go version from `go.mod`, so CI and developers can't drift apart.
- `-race` turns on Go's race detector. It is slower, but catches data races that plain tests miss.

To make the checks required, add a branch ruleset on `main` that requires these status checks to pass before
merging. Until you do, a red check is only advice.

## Practice and self-review
- Add `content-service` (Java 21, Maven) as a third job using `actions/setup-java`. Which lines change?
- Add a `lint` job and make both test jobs wait for it. What happens to the total run time, and is it worth it?
- Push two commits to a PR within a minute. What does `concurrency` do with the first run, and why not on `main`?
- Rename `service` to `svc` in the matrix but not elsewhere. Predict what actionlint reports, then run it.
- Why does every job start with `actions/checkout`, even though they're in the same workflow?

## References
- [Workflow syntax for GitHub Actions](https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax)
- [Contexts reference](https://docs.github.com/en/actions/reference/workflows-and-actions/contexts)
- [actionlint](https://github.com/rhysd/actionlint)
- [actions/setup-node](https://github.com/actions/setup-node)
