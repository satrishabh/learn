**Baseline:** Prometheus 3.16 and its `promtool`, the `kube-prometheus-stack` Helm chart (94.x, which ships
Grafana 13). **Prerequisites:** the *Metrics, logs and traces* lesson, Helm basics, and `kubectl` access to a cluster
for the install steps.

## What you will learn
How Prometheus collects metrics, how to install it with Grafana on Kubernetes, and the PromQL behind most service
dashboards, tested offline with `promtool`. Alerting is left for the SLO lesson.

## How Prometheus works
Prometheus **pulls**: every scrape interval it fetches each target's `/metrics` page and stores the samples. A
**series** is a metric name plus one set of labels, such as
`http_requests_total{job="content-service",status="500"}`. Services expose metrics with a client library:
`micrometer-registry-prometheus` for Spring Boot (content-service), `prom-client` for Node (auth-service) and
`prometheus/client_golang` for Go (progress-service).

The metric types:
- **Counter**: only goes up, and resets to zero on restart (`http_requests_total`). Always wrap it in `rate()`.
- **Gauge**: goes up and down (`process_resident_memory_bytes`, queue length). Read it directly.
- **Histogram**: counts observations into buckets (`..._bucket{le="0.25"}`). Use it for latency: buckets from many
  pods add up. A **summary** computes quantiles in the client, and those can't be combined across pods.

Name metrics in base units (`_seconds`, `_bytes`), with `_total` on counters.

## Install the stack on Kubernetes
```bash
helm repo add prometheus-community https://prometheus-community.github.io/helm-charts
helm install monitoring prometheus-community/kube-prometheus-stack -n monitoring --create-namespace
kubectl get secret monitoring-grafana -n monitoring -o jsonpath="{.data.admin-password}" | base64 -d
kubectl port-forward svc/monitoring-grafana 3000:80 -n monitoring
```

The chart installs the Prometheus Operator, Prometheus, Alertmanager, Grafana, node-exporter and ready-made
dashboards. Grafana's `admin` password is generated at install, so read it from the secret, then open
`http://localhost:3000`.

You don't edit a scrape config. You create a **ServiceMonitor**, and the operator turns it into one:

```yaml
apiVersion: monitoring.coreos.com/v1
kind: ServiceMonitor
metadata:
  name: content-service
  namespace: sarvaikam
  labels:
    release: monitoring        # without this label, this stack's Prometheus ignores the monitor
spec:
  selector:
    matchLabels:
      app: content-service     # labels on the Service object, not on the pods
  endpoints:
    - port: http               # the *name* of the Service port
      path: /actuator/prometheus
      interval: 30s
```

By default the chart only selects ServiceMonitors labelled `release: <release-name>`.

## PromQL you will use every day
```promql
# Rate: requests per second, per service
sum by (job) (rate(http_requests_total[5m]))

# Errors: share of requests that returned 5xx
sum by (job) (rate(http_requests_total{status=~"5.."}[5m]))
  / sum by (job) (rate(http_requests_total[5m]))

# Duration: 95th percentile latency (keep le in the by clause)
histogram_quantile(0.95, sum by (job, le) (rate(http_request_duration_seconds_bucket[5m])))
```

Traps:
- **`rate()` first, then `sum`.** `rate` handles counter resets per series. Summing raw counters first hides them.
- **Make the window at least four scrape intervals.** With a 30 s scrape, `[1m]` often holds too few samples.
- **Drop `le` and `histogram_quantile` returns nothing useful.** The quantile is an estimate, interpolated inside a
  bucket, so choose bucket boundaries near your targets.

Dashboards re-run queries on every refresh. Save expensive ones as **recording rules**, named
`level:metric:operations`, which Prometheus computes once per evaluation.

## Worked example
Save the three queries as recording rules and unit-test them against made-up series. `promtool` ships in the
Prometheus release archive. With it on your `PATH`, run:

```bash
cat > rules.yml <<'EOF'
groups:
  - name: content-service
    rules:
      - record: job:http_requests:rate5m
        expr: sum by (job) (rate(http_requests_total[5m]))
      - record: job:http_requests_errors:ratio_rate5m
        expr: |
          sum by (job) (rate(http_requests_total{status=~"5.."}[5m]))
          /
          sum by (job) (rate(http_requests_total[5m]))
      - record: job:http_request_duration_seconds:p95_5m
        expr: |
          histogram_quantile(0.95,
            sum by (job, le) (rate(http_request_duration_seconds_bucket[5m])))
EOF
cat > rules_test.yml <<'EOF'
rule_files: [rules.yml]
evaluation_interval: 1m
tests:
  - interval: 1m
    input_series:
      # two pods; '0+30x15' means start at 0 and add 30 every minute, 15 times
      - series: 'http_requests_total{job="content-service",instance="a",status="200"}'
        values: '0+30x15'
      - series: 'http_requests_total{job="content-service",instance="b",status="200"}'
        values: '0+24x15'
      - series: 'http_requests_total{job="content-service",instance="b",status="500"}'
        values: '0+6x15'
      - series: 'http_request_duration_seconds_bucket{job="content-service",le="0.5"}'
        values: '0+54x15'
      - series: 'http_request_duration_seconds_bucket{job="content-service",le="1"}'
        values: '0+60x15'
      - series: 'http_request_duration_seconds_bucket{job="content-service",le="+Inf"}'
        values: '0+60x15'
    promql_expr_test:
      - expr: job:http_requests:rate5m
        eval_time: 10m
        exp_samples:
          - labels: 'job:http_requests:rate5m{job="content-service"}'
            value: 1
      - expr: job:http_requests_errors:ratio_rate5m
        eval_time: 10m
        exp_samples:
          - labels: 'job:http_requests_errors:ratio_rate5m{job="content-service"}'
            value: 0.1
      - expr: round(job:http_request_duration_seconds:p95_5m, 0.001)
        eval_time: 10m
        exp_samples:
          - labels: '{job="content-service"}'
            value: 0.75
EOF
promtool check rules rules.yml
promtool test rules rules_test.yml
```

Expected output:

```text
Checking rules.yml
  SUCCESS: 3 rules found

Processing test file: rules_test.yml
  SUCCESS
```

The pods serve 30 + 24 + 6 = 60 requests a minute: 1 per second, with 6 in 60 failing. 54 of 60 requests finish
within 0.5 s and all within 1 s. The 57th (95%) is halfway through that bucket, so the estimate is 0.75 s. Without
`round`, the test fails with `got ... 7.499999999999998E-01`: floating-point maths.

## Practice and self-review
- Change the expected error ratio to `0.2` and run the test. Read the `exp` and `got` lines.
- Remove `le` from the `by` clause of the latency rule. What does `promtool check rules` say, and what does the test
  say?
- Add a rule for p95 latency per `job` and `route`. What does that do to the number of series?
- A new ServiceMonitor never shows up under *Status > Targets*. Name two things to check.

## References
- [Querying basics (PromQL)](https://prometheus.io/docs/prometheus/latest/querying/basics/)
- [Metric types](https://prometheus.io/docs/concepts/metric_types/)
- [Unit testing for rules](https://prometheus.io/docs/prometheus/latest/configuration/unit_testing_rules/)
- [kube-prometheus-stack chart](https://github.com/prometheus-community/helm-charts/tree/main/charts/kube-prometheus-stack)
