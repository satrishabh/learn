## Service-level objectives

- **SLI**: a measured indicator, e.g. % of requests under 300 ms
- **SLO**: the target, e.g. 99.9% over 30 days
- **Error budget**: 0.1% = about 43 minutes per month you may fail

## Alert on what users feel

Alert on **symptoms users feel** and on fast error-budget burn, not on every CPU spike:

```yaml
- alert: HighErrorRate
  expr: sum(rate(http_requests_total{status=~"5.."}[5m])) / sum(rate(http_requests_total[5m])) > 0.02
  for: 10m
  labels: { severity: page }
  annotations: { summary: 'Error rate above 2% for 10 minutes' }
```

Incidents: a clear on-call rotation, runbooks linked from alerts, an incident commander role, and blameless postmortems with action items.