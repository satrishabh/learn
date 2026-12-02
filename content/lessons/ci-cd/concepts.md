**Baseline:** tool-neutral ideas; later lessons use GitHub Actions, and the worked example runs on Node.js 24. **Prerequisites:** Git basics: commits, branches and pull requests.

## What you will learn
You will learn what continuous integration, continuous delivery and continuous deployment each promise, which
stages a pipeline needs and in what order, and how to measure delivery with the DORA metrics.

## Integration, delivery and deployment
The three terms build on each other. Each one needs the one before it.

| Practice | The promise | Who decides a release |
|---|---|---|
| Continuous integration (CI) | Every change is merged often, then built and tested automatically | Nothing is released yet |
| Continuous delivery | Every green build of the main branch is ready to release | A person presses a button |
| Continuous deployment | Every green build goes to production | The pipeline, with no human step |

CI is a habit before it is a tool. A team that merges a long-lived branch once a month has a CI server, not CI.
The value comes from **small changes merged at least daily** into one main branch, so conflicts and bugs show
up while the change is still fresh in your head. Keep branches short-lived, and hide unfinished features behind
a flag instead of keeping them on a branch.

The common trap is a slow or flaky pipeline. If the checks on a pull request take 40 minutes, or fail at random,
people batch changes together and re-run failures without reading them. Aim for fast feedback: about ten
minutes for the checks that block a merge. Fix or remove a flaky test the day it appears.

## Pipeline stages, cheapest first
A pipeline is a series of gates. Order them so that the cheapest, fastest checks fail first:

1. **Lint and format**: seconds, and catches typos and style problems.
2. **Unit tests**: no network or database, so they are fast and reliable.
3. **Build the artefact once**: a container image or a package, tagged with the commit SHA.
4. **Scan** the artefact for known vulnerabilities and leaked secrets.
5. **Integration tests** against real dependencies, such as PostgreSQL in a container.
6. **Deploy to staging**, then run **smoke tests**: a few quick requests that prove the service is alive.
7. **Deploy to production**: after a button press (delivery) or automatically (deployment).

**Build once, promote the same artefact.** Staging and production must run the identical image, identified
by its digest or commit SHA. Rebuilding for production means you ship something you never tested. Keep
environment differences in configuration, not in the build.

**Treat the pipeline as code.** It lives in the repository next to the code it builds, and changes to it go
through review like any other change. The next lesson writes one.

## Measuring delivery with DORA
DORA (DevOps Research and Assessment) studies how thousands of teams deliver software. Its current guide names
five software delivery metrics, in two groups:

- **Throughput:** change lead time (from commit to running in production), deployment frequency, and failed
  deployment recovery time.
- **Instability:** change fail rate (the share of deployments that need urgent intervention, such as a
  rollback or hotfix) and deployment rework rate (the share of deployments that are unplanned and caused by a
  production incident).

Older material lists four "key" metrics and calls recovery time "time to restore service". The idea is the
same. DORA's research finds that speed and stability go together: teams that ship small changes often also tend
to fail less and recover faster. Use the metrics to follow your own trend over time, not to rank teams. A target
on one number alone is easy to game.

## Worked example
This script computes the five metrics from one week of `content-service` deployments. Save it as `dora.mjs`
and run `node dora.mjs`.

```js
// One week of production deployments for content-service.
const deploys = [
  { committed: "2026-11-02T09:10Z", deployed: "2026-11-02T11:40Z" },
  { committed: "2026-11-03T14:00Z", deployed: "2026-11-03T15:05Z",
    failed: true, recovered: "2026-11-03T15:47Z" },
  { committed: "2026-11-03T15:20Z", deployed: "2026-11-03T15:45Z", hotfix: true },
  { committed: "2026-11-04T10:30Z", deployed: "2026-11-05T09:30Z" },
  { committed: "2026-11-06T08:00Z", deployed: "2026-11-06T10:00Z" },
];

const hours = (from, to) => (new Date(to) - new Date(from)) / 3_600_000;
const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
};
const pct = (n) => `${Math.round((100 * n) / deploys.length)}%`;

const failed = deploys.filter((d) => d.failed);
console.log("Deployment frequency:", deploys.length, "per week");
console.log("Change lead time (median):",
  median(deploys.map((d) => hours(d.committed, d.deployed))).toFixed(1), "h");
console.log("Change fail rate:", pct(failed.length));
console.log("Failed deployment recovery time (median):",
  Math.round(median(failed.map((d) => hours(d.deployed, d.recovered))) * 60), "min");
console.log("Deployment rework rate:", pct(deploys.filter((d) => d.hotfix).length));
```

Expected output:

```text
Deployment frequency: 5 per week
Change lead time (median): 2.0 h
Change fail rate: 20%
Failed deployment recovery time (median): 42 min
Deployment rework rate: 20%
```

The script uses the median, not the mean. The fourth change waited 23 hours overnight. That one outlier would
pull the mean lead time up to almost 6 hours and hide how quickly the other four shipped. In a real team these
records come from your CI/CD tool's deployment history and your incident tracker.

## Practice and self-review
- Your team deploys once a month and wants continuous deployment next week. Which practices must change first?
- Put these in pipeline order and say why: integration tests, lint, scan, unit tests, build.
- The production job runs `docker build` again with a `prod` tag. What is the risk, and what should it do?
- Add a sixth deployment that fails and takes 3 hours to recover. Predict the changed numbers, then run it.
- Why can a team that only targets "deployment frequency" make its delivery worse?

## References
- [DORA's software delivery performance metrics](https://dora.dev/guides/dora-metrics/)
- [Continuous integration (DORA capability)](https://dora.dev/capabilities/continuous-integration/)
- [About continuous integration with GitHub Actions](https://docs.github.com/en/actions/get-started/continuous-integration)
