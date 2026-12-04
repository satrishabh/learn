**Baseline:** Linux with curl 8 and systemd, and kubectl 1.37 for the Kubernetes commands. **Who this is
for:** engineers preparing for DevOps, SRE, platform or backend interviews with a "something is broken" scenario.

## What interviewers check

Scenario questions sound like "Errors went up after a deploy. What do you do?" There is rarely one right answer.
Interviewers check your **method**:

- you establish **impact and scope** before you touch anything;
- you ask **what changed**, because most incidents follow a change;
- you form a **hypothesis** and name the evidence that would confirm or rule it out;
- you **mitigate first** with a reversible step, and find the root cause afterwards;
- you **verify** recovery, keep evidence and plan follow-up work.

## The loop

1. **Impact:** who is affected, how badly, since when? Use user-facing signals: error rate, latency, failed
   checkouts.
2. **Scope:** all users or some? One region, zone, version, endpoint or customer? Compare healthy with unhealthy.
3. **Change:** deploys, configuration, feature flags, infrastructure, traffic, dependencies. Line up the times.
4. **Hypothesis and test:** "If the new version is at fault, errors are only on new pods." Check that.
5. **Mitigate:** roll back, turn off a flag, shift traffic or scale out. Choose reversible and low-risk.
6. **Verify and follow up:** the user-facing signal recovers. Then root cause, a postmortem and prevention.

Two checklists help you avoid tunnel vision. For a **service**, Google's four golden signals: latency, traffic,
errors and saturation. For a **resource** such as CPU, memory, disk or a connection pool, the USE method:
utilisation, saturation and errors.

## Weak and strong answers

**Question:** "Ten minutes after a deploy, API errors jump from 0.1% to 5%. What do you do?"

**Weak:** "I'd restart the pods and check the logs." A restart destroys evidence and doesn't fix a bad release.

**Strong:** "First, impact: 5% of requests failing is serious, so I'd open an incident and tell the channel I'm
investigating. The timing points at the deploy, so my first hypothesis is the new version. I'd check whether the
errors come only from new pods or one endpoint. If they do, I'd roll back straight away. That's quick and
reversible, and the old version ran fine yesterday. I'd save logs from a failing pod first. Then I'd confirm the
error rate returns to 0.1%. Only after that would I dig into the cause, for example a new query that times out
against production data."

## A troubleshooting walk-through

**Scenario:** `content-service` runs in the `prod` namespace. After a deploy, the 5xx rate climbs. Here is what
you would say and run.

**1. See it as a user sees it.** Prints the status code and total time of one request:

```bash
curl -sS -o /dev/null -w '%{http_code} %{time_total}s\n' https://api.example.com/v1/lessons/42
```

**2. Find what changed.** The rollout history shows revisions, and the pods show which are new:

```bash
kubectl rollout history deployment/content-service -n prod
kubectl get pods -n prod -l app=content-service -o wide
```

**3. Look for evidence on the failing pods.** `--prefix` shows which pod wrote each line. With a selector, `--tail`
defaults to 10 lines per pod, so set it:

```bash
kubectl logs -n prod -l app=content-service --since=15m --tail=200 --prefix | grep -i error
```

**4. Check a dependency.** If the service runs on a VM instead, host tools answer the same questions. Count connections
to PostgreSQL and read the service's error-level journal entries:

```bash
ss -tn state established '( dport = :5432 )' | wc -l
journalctl -u content-service --since "15 min ago" -p err
```

`wc -l` includes one header line, so subtract one. A count stuck at the pool's maximum suggests pool exhaustion.

**5. Keep evidence, then mitigate.** Save the logs, roll back and wait for the rollout to finish:

```bash
kubectl logs -n prod -l app=content-service --since=30m --tail=-1 --prefix > before-rollback.log
kubectl rollout undo deployment/content-service -n prod
kubectl rollout status deployment/content-service -n prod --timeout=5m
```

**6. Verify.** Repeat step 1 a few times and watch the error-rate dashboard return to its baseline. Then write down
the timeline while it's fresh.

## Traps

- **Restarting first.** It may help briefly, but it hides the cause, and replaced pods take their logs with them.
- **Trusting one graph.** Confirm with a second signal: logs, traces or a direct request.
- **Fixing forward under pressure** when a rollback is available and safer.
- **Changing several things at once,** so you can't tell which one helped.
- **Stopping at mitigation.** Without a root cause and prevention, it will happen again.

## Interview questions

The curl answers were run with curl 8.23.0 against this site (learn.sarvaikam.com, served by GitHub Pages), and the
shell answers in bash. Your timings will differ.

**Q: One request is slow. How do you tell whether it's DNS, the connection, TLS or the server?**
Ask curl for its phase timings: `-w 'dns=%{time_namelookup} connect=%{time_connect} tls=%{time_appconnect}
ttfb=%{time_starttransfer} total=%{time_total}'`. Each value is the time **since the start**, so subtract
neighbours. One run gave connect 0.146 s, TLS done at 0.193 s and the first byte at 0.487 s: about 47 ms of TLS
handshake and about 294 ms waiting for the server. A large gap before `connect` points at the network; a large gap
between `tls` and `ttfb` points at the server or what it calls.

**Q: Your health-check script runs `curl` and checks the exit code. The page returns 404. What does the script see?**
Success. `curl` exited 0 for a 404, because the HTTP transfer itself worked. With `-f` (`--fail`), the same request
printed `The requested URL returned error: 404` and exited 22. In scripts, use `-f`, or capture `%{http_code}` and
compare it yourself.

**Q: Two servers sit behind one hostname. How do you test a specific one without changing DNS?**
`--resolve host:port:address` pins the name to an address for that one request, and keeps the right hostname for TLS
and the `Host` header. `--resolve learn.sarvaikam.com:443:185.199.109.153` returned 200 from that address, though DNS
answered 185.199.108.153. It's the quick way to check whether one backend, region or new load balancer is the bad
one.

**Q: A dependency hangs rather than failing. How do you keep your checks from hanging with it?**
Set a time limit. `--max-time` caps the whole operation, and `--connect-timeout` caps the connection phase. With
`--max-time 0.01`, curl failed with `(28) Resolving timed out after 20 milliseconds` and exit code 28. A hang becomes
a clear failure, with the phase it stopped in. The same applies to service clients: a call without a timeout holds
a worker for as long as the dependency hangs.

**Q: `kubectl logs ... | grep -i error | wc -l` printed 0. Did the logs command work?**
You can't tell. A pipeline's exit status is the last command's: `false | wc -l` printed 0 and exited 0. With
`set -o pipefail`, the same pipeline exited 1. Also, `grep` exits 1 when nothing matches, so under `set -e` a clean
log can abort the script. Use `pipefail` in scripts, and handle "no matches" explicitly
(`grep ... || true`, or check for exit code 1 specifically). In GitHub Actions, the default shell matters: a step with
no `shell` runs `bash -e {0}`, without `pipefail`, while `shell: bash` runs `bash --noprofile --norc -eo pipefail {0}`.

**Q: Halfway through a rolling update, 1 of 4 pods is new and the overall error rate is 5%, against 0.1% before.
What does that say about the new pod?**
If traffic is spread evenly, (3 × 0.1% + x) ÷ 4 = 5% gives x ≈ 19.7%: the new pod fails about one request in five.
Errors that started exactly when the rollout began and are concentrated on new pods point strongly at the release.
Confirm it with errors per pod (the `--prefix` logs above, or a per-pod metric), then roll back.

## Practise it

**Practice:** Answer aloud, in under four minutes: "Latency for one API doubled an hour ago, with no deploy." Use
the six-step loop. Name three hypotheses (for example a slow dependency, a traffic spike, a noisy neighbour), the
evidence and command that would test each, and the mitigation you would choose for each.

## References
- [Monitoring distributed systems: the four golden signals (Google SRE book)](https://sre.google/sre-book/monitoring-distributed-systems/)
- [The USE method (Brendan Gregg)](https://www.brendangregg.com/usemethod.html)
- [`kubectl rollout`](https://kubernetes.io/docs/reference/kubectl/generated/kubectl_rollout/)
- [curl manual: `--write-out`](https://curl.se/docs/manpage.html)
