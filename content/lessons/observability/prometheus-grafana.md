## Install the monitoring stack

Install the full stack into Kubernetes:

```bash
helm repo add prometheus-community https://prometheus-community.github.io/helm-charts
helm install monitoring prometheus-community/kube-prometheus-stack -n monitoring --create-namespace
```

## Query with PromQL

Prometheus **scrapes** `/metrics` endpoints. Useful PromQL:

```promql
# requests per second by service
sum by (service) (rate(http_requests_total[5m]))

# 95th percentile latency
histogram_quantile(0.95, sum by (le) (rate(http_request_duration_seconds_bucket[5m])))

# error ratio
sum(rate(http_requests_total{status=~"5.."}[5m])) / sum(rate(http_requests_total[5m]))
```

Expose metrics: Spring Boot via `micrometer-registry-prometheus`, Node via `prom-client`, Go via `prometheus/client_golang`. Build dashboards in **Grafana**.