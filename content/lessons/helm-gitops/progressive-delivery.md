**Baseline:** Argo Rollouts 1.10 (`argoproj.io/v1alpha1` Rollout and AnalysisTemplate), Prometheus from `kube-prometheus-stack`, and Argo CD 3.6. **Prerequisites:** the *Deployment strategies* and *GitOps with Argo CD* lessons, and basic PromQL from the *Prometheus and Grafana* lesson.

## What you will learn
You will replace a Deployment with an Argo Rollouts canary, let Prometheus metrics decide whether it continues,
and understand what happens on success, failure and missing data.

## Why a plain Deployment isn't enough
A Deployment's rolling update moves on as soon as new pods are **ready**, not when they're **correct**, so a
version that fails every request still rolls out completely. **Progressive delivery** releases in steps,
measures each step, and stops automatically when the numbers are bad. Argo Rollouts provides it as a controller
and a `Rollout` resource. A Rollout has the same pod
`template` and `selector` as a Deployment, plus a `strategy` that is either `canary` or `blueGreen`. To migrate an
existing Deployment without rewriting it, a Rollout can point at it with `workloadRef`.

## Canary steps and how weight works
A canary strategy is a list of `steps`:

- `setWeight: 20` sends about 20% of traffic to the new version.
- `pause: { duration: 2m }` waits; `pause: {}` waits until someone runs `kubectl argo rollouts promote`.
- `analysis` runs an **AnalysisTemplate** and blocks until it passes or fails.

After the last step, the Rollout moves to 100% and the new version becomes stable.

**How weight is achieved matters.** Without a `trafficRouting` section, Argo Rollouts can only change pod
counts. With 5 replicas, `setWeight: 20` means 1 new pod and 4 old ones, and the Service spreads requests across
pods, so the split is approximate. With 3 replicas you can't get close to 10%. For exact percentages, configure a
traffic router such as Istio, the AWS Load Balancer Controller, or the Gateway API plugin. The router then splits
traffic by weight, independent of pod counts.

**Blue/green** is the other strategy. The new version starts in full behind a `previewService`, analysis can run
against it (`prePromotionAnalysis`), and promotion switches the `activeService` to it in one move.

## Analysis: letting metrics decide
An AnalysisTemplate runs a query, checks a condition and counts results:

- `interval` and `count` set how often and how many times it measures.
- `successCondition` is an expression over `result`. For Prometheus, `result` is the query's vector, so the
  value is `result[0]`.
- `failureLimit` is how many failed measurements are tolerated. The default is 0.

If an analysis step fails, the Rollout **aborts**: the canary weight goes back to zero, the stable version takes
all traffic again, and the Rollout is marked `Degraded`. Nobody needs to wake up to roll back. A measurement is
**inconclusive** when you set both a `successCondition` and a `failureCondition` and neither is true, and an
inconclusive run pauses the Rollout for a human. Set at least one condition: a metric with neither counts every
measurement as a success unless the query fails.

Three traps:

1. **Measure the canary, not everyone.** At 20%, an overall error rate dilutes a broken canary five times. The
   example below gives the canary its own Service, so its metrics carry their own `service` label.
2. **No traffic means no data.** If the canary has served nothing, the query returns an empty vector (no
   series) or `NaN` (0 divided by 0). On an empty vector, `result[0]` fails with "index out of range", which
   counts as an error, not a pass. Decide explicitly: the example treats an empty result as a failure with
   `len(result) > 0 && ...`, and `NaN >= 0.99` is false, so `NaN` fails too.
3. **Measure long enough.** A two-minute window at low traffic is noise. Match `interval`, `count` and the
   PromQL range to your request rate.

## Worked example
`content-service` as a canary Rollout, with a success-rate check against Prometheus:

```yaml
apiVersion: argoproj.io/v1alpha1
kind: Rollout
metadata:
  name: content-service
  namespace: sarvaikam
spec:
  replicas: 5
  revisionHistoryLimit: 3
  selector:
    matchLabels: { app: content-service }
  template:
    metadata:
      labels: { app: content-service }
    spec:
      containers:
        - name: content-service
          image: registry.example.com/sarvaikam/content-service:3f9c2e1
          ports:
            - { name: http, containerPort: 8081 }
          readinessProbe:
            httpGet: { path: /api/content/actuator/health/readiness, port: http }
  strategy:
    canary:
      stableService: content-service
      canaryService: content-service-canary
      steps:
        - setWeight: 20            # 1 of 5 pods runs the new version
        - pause: { duration: 2m }
        - analysis:
            templates:
              - templateName: success-rate
            args:
              - name: service
                value: content-service-canary
        - setWeight: 60
        - pause: { duration: 5m }
        - pause: {}                # wait for a human: kubectl argo rollouts promote
---
apiVersion: argoproj.io/v1alpha1
kind: AnalysisTemplate
metadata:
  name: success-rate
  namespace: sarvaikam
spec:
  args:
    - name: service
  metrics:
    - name: success-rate
      interval: 1m
      count: 3
      failureLimit: 1
      successCondition: len(result) > 0 && result[0] >= 0.99
      provider:
        prometheus:
          address: http://monitoring-kube-prometheus-prometheus.monitoring.svc:9090
          query: |
            sum(rate(http_server_requests_seconds_count{namespace="sarvaikam", service="{{args.service}}", status!~"5.."}[2m]))
            /
            sum(rate(http_server_requests_seconds_count{namespace="sarvaikam", service="{{args.service}}"}[2m]))
```

Every field was checked against the Argo Rollouts v1.10.2 CRD schemas, and the `successCondition` with the
`expr` library that Rollouts uses: `true` for `[0.995]`, `false` for `[0.97]` and for an empty result. The address
is the Prometheus Service that `kube-prometheus-stack` creates for a release named `monitoring`. Running it needs
a cluster, so this is a walkthrough:

1. Install the controller: `kubectl create namespace argo-rollouts`, then
   `kubectl apply -n argo-rollouts -f https://github.com/argoproj/argo-rollouts/releases/latest/download/install.yaml`.
   Install the `kubectl-argo-rollouts` plugin from the same release.
2. Create two Services, `content-service` and `content-service-canary`, both selecting `app: content-service`.
   The controller adds a pod-template-hash to each selector, so one reaches only stable pods and the other only
   canary pods. A ServiceMonitor that selects both gives the metrics their `service` label.
3. Commit the manifests to the deploy repository for Argo CD to apply. Change the image tag in Git, then watch
   with `kubectl argo rollouts get rollout content-service -n sarvaikam --watch`.
4. A failed analysis aborts by itself; `kubectl argo rollouts abort` stops a rollout by hand. Git still names the
   bad image, so Argo CD shows the app as degraded until you revert the commit.

## Practice and self-review
- With 5 replicas and no traffic router, what does `setWeight: 60` mean in pods? What about with 3 replicas?
- The canary's error rate is 3%, the stable's is 0.1%, and the canary has 20% of traffic. What overall error
  rate would a query over both show, and would it pass a 99% threshold?
- Change the template to treat "no data" as a pass. When is that acceptable, and when is it dangerous?
- Add a second metric for p95 latency under 300 ms using `histogram_quantile`.
- Why does the last `pause: {}` make sense for `content-service` but perhaps not for an internal batch API?

## References
- [Argo Rollouts canary strategy](https://argo-rollouts.readthedocs.io/en/stable/features/canary/)
- [Analysis and progressive delivery](https://argo-rollouts.readthedocs.io/en/stable/features/analysis/)
- [Prometheus metric provider](https://argo-rollouts.readthedocs.io/en/stable/analysis/prometheus/)
- [Installation](https://argo-rollouts.readthedocs.io/en/stable/installation/)
