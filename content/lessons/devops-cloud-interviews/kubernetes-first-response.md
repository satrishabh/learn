**Baseline:** Kubernetes and kubectl 1.37. **Prerequisites:** steps 1 and 2, and basic Kubernetes objects:
Pods, Deployments and Services.

## What interviewers check

"Pods for a service keep restarting. Walk me through it." Interviewers check that you:

- start from the **user impact** and the affected service, not from `kubectl delete pod`;
- move from **broad to specific**: Deployment, then pods, then one pod's events, state and logs;
- read the **status and exit details** correctly and know what each usually means;
- choose a **scoped, reversible** fix, and verify that the service recovers;
- know what **evidence** you would still need for the root cause.

## Read the status

`kubectl get pods` tells you which kind of problem you have. Each status points to a different next command.

| What you see | Usually means | Look at |
|---|---|---|
| `Pending` | No node fits: not enough CPU or memory for the requests, taints, affinity, or an unbound volume | `describe pod`, the `FailedScheduling` event |
| `ErrImagePull`, `ImagePullBackOff` | Wrong image name or tag, missing registry credentials, registry unreachable | `describe pod` events |
| `CrashLoopBackOff` | The container starts and exits again and again. Kubernetes waits longer between restarts each time | `logs --previous`, and the last state and exit code in `describe` |
| Last state `OOMKilled`, exit code 137 | The container went over its memory limit and was killed | Memory limit against real usage; a leak or a spike |
| `Running` but `0/1` ready | The readiness probe fails, so the pod receives no Service traffic | Probe events in `describe`, and the EndpointSlices |
| `CreateContainerConfigError` | A referenced ConfigMap, Secret or key does not exist | `describe pod` events |

Two distinctions interviewers like. A failing **liveness** probe restarts the container. A failing **readiness**
probe only removes the pod from load balancing. And exit code 137 is 128 + 9, the `SIGKILL` signal: an
out-of-memory kill or a kill after the grace period ran out.

## A troubleshooting walk-through

**Scenario:** after a deploy, `content-service` in the `prod` namespace has pods in `CrashLoopBackOff`, and some
requests fail.

**1. Is the rollout healthy? How many replicas are ready, compared with the desired count?**

```bash
kubectl get deployment content-service -n prod
kubectl rollout status deployment/content-service -n prod --timeout=30s
kubectl get pods -n prod -l app=content-service -o wide
```

A rolling update stops making progress when new pods never become ready, and the old pods it hasn't replaced keep
serving. With the default `maxUnavailable` of 25%, the service may be degraded but not down. Say so: it changes how
urgent the fix is.

**2. Why is one pod failing?** Read its events and its last terminated state:

```bash
kubectl describe pod content-service-7d9f8c6b5-x2k4q -n prod
kubectl events -n prod --for pod/content-service-7d9f8c6b5-x2k4q
```

**3. What did the crashed container say?** `--previous` shows the logs of the last terminated container, which is
the one that crashed:

```bash
kubectl logs content-service-7d9f8c6b5-x2k4q -n prod --previous
```

**4. Is traffic reaching only ready pods?**

```bash
kubectl describe endpointslices -n prod -l kubernetes.io/service-name=content-service
```

Each endpoint shows its pod and `Ready: true` or `false`. A pod failing its readiness probe stays listed, marked not
ready, and gets no traffic. `kubectl get endpointslices` lists every address either way, so it can't tell you this.

**5. Mitigate, then verify.** Suppose the logs show `missing required setting DATABASE_URL`: the new version expects
configuration that was never added. The quickest safe step is to roll back, then fix the configuration and roll
forward.

```bash
kubectl rollout undo deployment/content-service -n prod
kubectl rollout status deployment/content-service -n prod --timeout=5m
```

## Reproduce each status

Reading a status is easier once you have caused it. Each manifest below is one Pod that fails in one way from the
table above. Apply it to a test cluster (kind or minikube is enough), then run `kubectl get pod` and
`kubectl describe pod` on it. This site's CI applies all five to a kind cluster and checks that each reaches the
state described.

**A crash at startup.** The process exits with code 1, so the kubelet restarts it with a growing delay:
`CrashLoopBackOff`, with the last state `Error`, exit code 1. `kubectl logs --previous` shows the message.

```yaml
apiVersion: v1
kind: Pod
metadata:
  name: crash-on-start
spec:
  containers:
    - name: app
      image: busybox:1.37
      command: ["sh", "-c", "echo 'missing required setting DATABASE_URL' >&2; exit 1"]
```

**Out of memory.** `tail /dev/zero` reads a "line" that never ends, so its memory grows until it passes the 32 MiB
limit and the kernel kills it: last state `OOMKilled`, exit code 137.

```yaml
apiVersion: v1
kind: Pod
metadata:
  name: out-of-memory
spec:
  containers:
    - name: app
      image: busybox:1.37
      command: ["sh", "-c", "tail /dev/zero"]
      resources:
        limits:
          memory: 32Mi
```

**Running but not ready.** The readiness probe looks for a file that never appears. The pod shows `Running` and
`0/1` ready, and never restarts: a failing readiness probe only takes the Pod out of Service endpoints. Liveness and
startup probe failures are what restart a container.

```yaml
apiVersion: v1
kind: Pod
metadata:
  name: never-ready
spec:
  containers:
    - name: app
      image: busybox:1.37
      command: ["sh", "-c", "sleep 3600"]
      readinessProbe:
        exec:
          command: ["cat", "/tmp/ready"]
        periodSeconds: 2
```

**A missing Secret.** The container can't be created until the Secret exists: `CreateContainerConfigError`.

```yaml
apiVersion: v1
kind: Pod
metadata:
  name: missing-secret
spec:
  containers:
    - name: app
      image: busybox:1.37
      command: ["sh", "-c", "sleep 3600"]
      env:
        - name: DATABASE_URL
          valueFrom:
            secretKeyRef:
              name: db-credentials
              key: url
```

**Nowhere to run.** No node has 1,000 CPUs to offer, so the Pod stays `Pending` and the scheduler records a
`FailedScheduling` event saying why.

```yaml
apiVersion: v1
kind: Pod
metadata:
  name: too-big
spec:
  containers:
    - name: app
      image: busybox:1.37
      command: ["sh", "-c", "sleep 3600"]
      resources:
        requests:
          cpu: "1000"
```

## Weak and strong answers

**Weak:** "I'd delete the pods so they restart, and if that doesn't work, restart the nodes."

**Strong:** "First, impact: is the service degraded or down? I'd compare ready replicas with desired, and check
the error rate. Then I'd look at one failing pod. Its status tells me which branch I'm on. For `CrashLoopBackOff`
I want the exit code and the logs from the previous container. A 137 with `OOMKilled` points to memory. An app
error at startup points to configuration or a dependency. If this started with a deploy, I'd roll back first. It's
one command and easy to reverse. Then I'd find the cause in the logs I saved, and add a check so the pipeline
catches it next time."

## Traps

- **Deleting pods as a first step.** The Deployment recreates them in the same broken state, and you lose the
  previous container's logs.
- **Raising limits blindly.** Doubling memory hides a leak, which then returns later and bigger.
- **Confusing liveness with readiness.** A liveness probe that checks the database restarts every pod when the
  database is slow.
- **Debugging the wrong namespace or context.** Check `kubectl config current-context` and pass `-n` explicitly.
- **Forgetting the user.** Pod status is the means. The error rate is what you are fixing.

## Interview questions

The cluster answers below come from this site's CI, which applies the five Pods above to a kind cluster (Kubernetes
1.37) and records the state it sees; the signal exit codes were checked in a local shell.

**Q: A pod is in `CrashLoopBackOff`. What is its phase?**
`Running`. The phase describes the Pod, and the waiting reason describes its container: in every CI run the phase
was `Running`, with the last state `Error` and exit code 1. Depending on when CI looked, the container was waiting
in `CrashLoopBackOff` or between restarts, after 1 or 3 restarts, and once it had just started again and showed
`ready=true`, because the Pod has no readiness probe. So a dashboard that counts "Running" pods can look healthy
while every container is crashing. Look at restart counts and the last state too.

**Q: The last state says `OOMKilled`, exit code 137. What happened, and what is 143?**
The container went over its memory limit and the kernel killed it: the 32 MiB Pod above showed exactly that, and
then went into `CrashLoopBackOff` like any other crash. 137 is 128 + 9 (`SIGKILL`); a local shell killed with
`SIGKILL` also exited 137. 143 is 128 + 15 (`SIGTERM`), the polite stop Kubernetes sends first: a container that
exits 143 was asked to stop and did, which is normal during a rollout or scale-down.

**Q: A pod shows `Running` and `0/1` ready, with no restarts. Is something wrong?**
Its readiness probe is failing, so it gets no Service traffic, but nothing restarts it: CI saw `running=true`,
`ready=false` and 0 restarts, and the same 20 seconds later. Only **liveness** and **startup** probe failures
restart a container. Check the probe's events in `kubectl describe pod`, and whether its endpoint shows
`Ready: false` in `kubectl describe endpointslices`.

**Q: A pod is `Pending` with `CreateContainerConfigError`. Where do you look?**
At what the container references. CI saw `phase=Pending`, the container waiting with
`CreateContainerConfigError`, and the message `secret "db-credentials" not found`. The image was never the
problem, so pulling it again won't help: create the Secret (or fix the name or key), and the kubelet starts the
container on its next try, without a redeploy.

**Q: A pod stays `Pending` with no container state at all. Why?**
It was never scheduled. The `FailedScheduling` event said `0/1 nodes are available: 1 Insufficient cpu.` and that
preemption wouldn't help, because the Pod asked for 1,000 CPUs. The same event names taints, affinity rules or
unbound volumes when those are the cause, so `kubectl describe pod` (or `kubectl events`) answers this in one step.
Lower the request, or add capacity.

**Q: How would you test that your runbook's diagnosis steps work?**
Break things on purpose in a test cluster, as the five Pods above do, and check that each step points at the cause.
This site's CI does it on every change to the lesson: a script applies each manifest, waits for the state the text
describes (`CrashLoopBackOff` with exit 137 and `OOMKilled`, for example), and fails the build if the cluster
behaves differently. A runbook that has never met the failure it describes is a guess.

## Practise it

**Practice:** For each status in the table, say the first command you would run and one possible fix, in under 30
seconds each. Then explain aloud how you'd investigate a Deployment whose new pods stay `Running` but `0/1`
ready, while the old pods still serve traffic.

## References
- [Debug pods (Kubernetes)](https://kubernetes.io/docs/tasks/debug/debug-application/debug-pods/)
- [Pod lifecycle: phases, container states and restart back-off](https://kubernetes.io/docs/concepts/workloads/pods/pod-lifecycle/)
- [Liveness, readiness and startup probes](https://kubernetes.io/docs/concepts/configuration/liveness-readiness-startup-probes/)
- [`kubectl events`](https://kubernetes.io/docs/reference/kubectl/generated/kubectl_events/)
