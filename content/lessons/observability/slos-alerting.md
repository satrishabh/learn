**Baseline:** Prometheus 3.16 and `promtool` 3.16, with Alertmanager routing the alerts. **Prerequisites:** the
*Prometheus and Grafana* lesson (PromQL, recording rules, `promtool test rules`) and the RED method.

## What you will learn
How to turn "the service should be reliable" into a number: an SLI, an SLO and an error budget. Then how to alert
on the **rate** at which you spend that budget, test the alerts offline, and run an incident when they fire.

## SLIs, SLOs and error budgets
- An **SLI** (service level indicator) is a ratio of good events to all events, measured where users feel it.
  For content-service: "the share of lesson requests that return a non-5xx response", or "the share served
  within 300 ms".
- An **SLO** is the target for that SLI over a window, such as 99.9% over 30 days.
- The **error budget** is what the SLO lets you fail: 0.1% of requests. If all requests failed, it would last
  0.1% of 30 days, which is 43.2 minutes.

| SLO (30 days) | Error budget | All-out outage allowed |
|---|---|---|
| 99% | 1% | 7.2 hours |
| 99.9% | 0.1% | 43.2 minutes |
| 99.99% | 0.01% | 4.3 minutes |

Each extra nine costs more engineering and allows less change, so pick the lowest target users are happy with.
Agree an **error budget policy** in advance: for example, when the budget is spent, feature releases pause until
it recovers. Traps: an SLO of 100% leaves no room for any change,
and an SLI measured on CPU or pod restarts is not what users feel.

## Alert on burn rate, not on thresholds
A rule like "error ratio above 2% for 10 minutes" pages for short blips that barely touch the budget, and stays
silent through a steady 0.5% that would spend it in a week. Instead, measure the **burn rate**: how fast you
spend the budget compared with exactly using it up over the window.

```text
burn rate = observed error ratio / (1 - SLO)
budget spent = burn rate x alert window / SLO period
```

At burn rate 1 the budget lasts exactly 30 days. At 14.4 it is gone in 50 hours, and one hour at that rate
spends 2% of it. The Google SRE workbook recommends **multiwindow, multi-burn-rate** alerts for a 99.9% SLO:

| Severity | Long window | Short window | Burn rate | Budget spent when it fires |
|---|---|---|---|---|
| Page | 1 hour | 5 minutes | 14.4 | 2% |
| Page | 6 hours | 30 minutes | 6 | 5% |
| Ticket | 3 days | 6 hours | 1 | 10% |

The **long** window proves the problem is significant. The **short** window (about 1/12 of the long one) proves it
is still happening, so the alert stops soon after a fix instead of firing for another hour. Both must be true.

## From alert to incident
- **Route by severity.** Alertmanager groups, deduplicates and silences alerts, then routes them by labels:
  `severity: page` wakes someone, `severity: ticket` opens a ticket.
- **Every page links a runbook** in its annotations: what the alert means, the first queries to run, and how to
  roll back.
- **Run incidents with roles.** An incident commander coordinates and decides, an operations lead fixes, and a
  communications lead updates users and stakeholders. Keep a timestamped timeline as you go.
- **Write a blameless postmortem**: impact (budget spent), timeline, root causes, and action items with owners.
  Ask "how did the system let this happen?", not "who did it?".

## Worked example
This script writes the fast-burn page for content-service and a unit test. Errors run at 2% (burn rate 20) for
70 minutes, and then a fix ships. With `promtool` on your `PATH`, run:

```bash
cat > slo-rules.yml <<'EOF'
groups:
  - name: content-service-slo
    rules:
      - record: job:slo_errors_per_request:ratio_rate5m
        expr: |
          sum by (job) (rate(http_requests_total{status=~"5.."}[5m]))
          / sum by (job) (rate(http_requests_total[5m]))
      - record: job:slo_errors_per_request:ratio_rate1h
        expr: |
          sum by (job) (rate(http_requests_total{status=~"5.."}[1h]))
          / sum by (job) (rate(http_requests_total[1h]))
      - alert: ErrorBudgetFastBurn       # SLO 99.9%, so the budget is 0.001
        expr: |
          job:slo_errors_per_request:ratio_rate1h > (14.4 * 0.001)
          and job:slo_errors_per_request:ratio_rate5m > (14.4 * 0.001)
        labels:
          severity: page
        annotations:
          summary: "{{ $labels.job }} is burning its 30-day error budget 14.4x too fast"
          runbook_url: https://runbooks.example.com/content-service/error-budget
EOF
cat > slo-test.yml <<'EOF'
rule_files: [slo-rules.yml]
evaluation_interval: 1m
tests:
  - interval: 1m
    input_series:
      - series: 'http_requests_total{job="content-service",status="200"}'
        values: '0+588x130'          # 9.8 good requests a second
      - series: 'http_requests_total{job="content-service",status="500"}'
        values: '0+12x70 840x60'     # 0.2 errors a second for 70 minutes, then none
    alert_rule_test:
      - eval_time: 60m
        alertname: ErrorBudgetFastBurn
        exp_alerts:
          - exp_labels:
              job: content-service
              severity: page
            exp_annotations:
              summary: "content-service is burning its 30-day error budget 14.4x too fast"
              runbook_url: https://runbooks.example.com/content-service/error-budget
      - eval_time: 80m               # 1h ratio still high, 5m ratio back to zero
        alertname: ErrorBudgetFastBurn
        exp_alerts: []
EOF
promtool check rules slo-rules.yml
promtool test rules slo-test.yml
```

Expected output:

```text
Checking slo-rules.yml
  SUCCESS: 3 rules found

Processing test file: slo-test.yml
  SUCCESS
```

At 60 minutes both ratios are 0.02, above the 0.0144 threshold, so the page fires. At 80 minutes the 1-hour ratio
is still about 0.0167, because 50 of its 60 minutes had errors, but the 5-minute ratio is 0. The short window
clears the alert minutes after the fix. A 1-hour window alone would keep paging until about minute 87, as long
as more than 43 of its 60 minutes still hold errors.

## Practice and self-review
- Add the 6-hour/30-minute page from the table, with its two recording rules, and a test showing it firing at 60m.
- Set the second `eval_time` to `71m`, then `72m`. At which one does the alert stop, and why so soon after the fix?
- Your SLO is 99.5%. Rewrite the fast-burn threshold, and work out how long a total outage takes to spend 2% of a
  30-day budget.
- Write an SLI for "lessons load fast enough" using the `http_request_duration_seconds_bucket` histogram.
- List the sections of a postmortem, and explain why it names no one as the cause.

## References
- [Alerting on SLOs (Google SRE workbook)](https://sre.google/workbook/alerting-on-slos/)
- [Implementing SLOs (Google SRE workbook)](https://sre.google/workbook/implementing-slos/)
- [Alerting rules (Prometheus)](https://prometheus.io/docs/prometheus/latest/configuration/alerting_rules/)
- [Postmortem culture (Google SRE book)](https://sre.google/sre-book/postmortem-culture/)
