**Baseline:** SRE practice as described in the Google SRE books; the query example uses PromQL.
**Prerequisites:** steps 1 to 3 of this track.

## What interviewers check

Reliability questions come in two forms: "How would you define reliability for this service?" and "Tell me about an
incident you handled." Interviewers check that you:

- define reliability from the **user's point of view**, with SLIs and SLOs tied to real needs;
- use the **error budget** to make decisions, such as when to slow releases;
- run an incident with clear **roles, communication and mitigation first**;
- learn **blamelessly**: contributing factors and safeguards, not a person to blame;
- follow through with **action items** that have owners and dates.

## SLIs, SLOs and error budgets

- **SLI (service level indicator):** a measurement of what users experience, usually a ratio. Example: the share of
  lesson-page requests that succeed in under 300 ms.
- **SLO (service level objective):** the target for that SLI over a window. Example: 99.9% over 30 days.
- **SLA (service level agreement):** a contract with consequences, such as refunds. It is usually looser than the
  SLO, so you are warned before you breach it.
- **Error budget:** 100% minus the SLO. It is the unreliability you can afford.

| SLO over 30 days | Error budget | As full downtime |
|---|---|---|
| 99% | 1% | 7.2 hours |
| 99.9% | 0.1% | 43.2 minutes |
| 99.95% | 0.05% | 21.6 minutes |
| 99.99% | 0.01% | about 4.3 minutes |

The budget turns arguments into decisions. If it is healthy, ship faster and run experiments. If it is spent, an
error budget policy might pause risky releases and move people to reliability work. Each extra nine costs far more
than the last, so choose the SLO from what users need, not "as high as possible".

An SLI as a PromQL query, the share of `content-service` requests that returned a 5xx over five minutes:

```promql
sum(rate(http_requests_total{job="content-service", code=~"5.."}[5m]))
/
sum(rate(http_requests_total{job="content-service"}[5m]))
```

The metric and label names depend on your instrumentation. Alert on how fast the budget is burning, not on every
blip.

## Running an incident

1. **Declare it early** and set a severity. Downgrading later is cheap.
2. **Assign roles:** an incident commander who coordinates and decides, someone doing the hands-on work, and someone
   handling communication. In a small team, one person may hold two roles, but say who holds which.
3. **Mitigate first:** roll back, fail over, turn off a flag or shed load. The root cause can wait until users are
   safe.
4. **Communicate on a schedule:** what is known, what is being done, and when the next update comes.
5. **Keep a timeline** as you go. It is the backbone of the postmortem.
6. **Close it** when the user-facing signal is back to normal, not when a fix is merged.

The **postmortem** covers impact, timeline, contributing factors, what went well, where you got lucky, and action
items with owners. It is **blameless**: if one person's action could cause an outage, the system allowed it, and
that is what you fix.

## A model incident answer

**Question:** "Tell me about an incident you were involved in."

**Example answer** (invented scenario):

- **S:** "I was on call for our lesson-content API. One evening, the burn-rate alert fired: about 8% of requests
  were failing, against an SLO of 99.9%."
- **T:** "I was the first responder, so I took incident commander until someone more senior joined."
- **A:** "I declared a severity-2 incident and posted in the incident channel. The errors started twelve minutes
  after a deploy, and only new pods logged them, so I asked a colleague to roll back. Meanwhile I posted updates
  every fifteen minutes. The error rate was back to normal eight minutes after the rollback. About 25 minutes at 8%
  errors is two minutes of full outage, so we'd used roughly 5% of the month's 43-minute error budget. In the
  postmortem we found that the new version opened a database connection per request. Load tests hadn't caught it,
  because staging had a tenth of production's traffic."
- **R:** "We added a connection-pool metric with an alert, a canary step that compares error rates before full
  rollout, and a load test at production volume. Each action had an owner and a date, and all three were done
  within a month. A similar bug a quarter later stopped at the canary with no user impact."

The answer leads with impact and mitigation, keeps the people out of the blame, and ends with prevention that was
shown to work.

## Traps

- **Choosing a target with no user need behind it.** "Five nines" for an internal report generator wastes money.
- **Naming numbers the scenario didn't give** as if they were facts. Say they are assumptions.
- **Root-cause hunting before mitigation** while users are still affected.
- **Blaming a person**, or "human error" as the root cause.
- **Action items with no owner**, which never get done.

## Interview questions

All arithmetic and simulations ran in Python 3.15.2. The error budget table and the incident's "roughly 5%"
(4.6%) above were recomputed and match. Traffic figures are assumptions, stated in each answer.

**Q: What is a burn rate, and why alert on 14.4?**
The burn rate is how fast you spend the error budget, relative to spending it evenly over the window. At 1, a 30-day
budget lasts exactly 30 days. At 14.4, it's gone in 50 hours, and one hour at that rate uses 2% of the month's
budget. That's the page-worthy threshold in the SRE workbook. The same arithmetic gives its other two rows: 6 for 6
hours uses 5%, which the workbook also pages on, and 1 for 3 days uses 10%, which it raises as a ticket.

**Q: Why pair the 1-hour burn-rate alert with a 5-minute window?**
So the alert stops soon after the problem does. In a simulation of 10% errors for 30 minutes against a 99.9% SLO,
the 1-hour window crossed the 14.4 threshold at minute 9 and kept firing until minute 81, 51 minutes after recovery,
because the bad half hour stays in the window. Requiring the 5-minute window too ("and the last 5 minutes are still
burning") cleared the alert at minute 34. The long window stops brief blips from paging anyone; the short one shows
the problem is still happening.

**Q: The same 10-minute outage, at 3 a.m. or at peak. Does it cost the same?**
Not with a request-based SLI. Assume a billion requests a month and a 99.9% SLO, so a budget of 1,000,000 failed
requests. At 10 requests a second, a 10-minute outage fails 6,000 requests, 0.6% of the budget. At 1,000 a second, it
fails 600,000, which is 60%. A time-based SLI (bad minutes) would charge both the same. Choose deliberately, and say
which one you're using.

**Q: A service gets 1,000 requests a day. Is 99.9% a sensible SLO?**
Check the numbers first. Over 30 days, that's 30,000 requests and a budget of 30 failures. One bad deploy that fails
50 requests spends more than the whole month's budget, and a single slow client can trip the alerts. For low-traffic
services, use a longer window, accept a lower target, or add synthetic probes so the SLI has enough events to be
meaningful.

**Q: The average latency is 139 ms. Is the 300 ms objective met?**
The average can't tell you. In a simulation where 2% of requests hit a slow path (1.5 to 4 seconds), the mean was
139 ms and the median 82 ms, but the p99 was 2,786 ms, and only 97.97% of requests finished under 300 ms. That misses
a "99% under 300 ms" SLO. Define latency SLIs as the share of requests under a threshold (or a percentile), never as
an average.

**Q: The SLA says 99.9%. What SLO do you set internally?**
A stricter one, so you're warned before the contract is breached. With an SLO of 99.95% against an SLA of 99.9%, the
internal budget is 21.6 minutes a month against 43.2. When the internal budget runs out, there are still about 21.6
minutes of full outage before the SLA's consequences apply. That gap is time to slow releases and fix things.

## Practise it

**Practice:** Pick a service you know. Write one SLI as a ratio, an SLO with its window, and the error budget in
minutes. Then prepare a two-minute incident story with impact, your role, the mitigation, the communication and
one prevention step. Practise answering "What would you do differently?"

## References
- [Service level objectives (Google SRE book)](https://sre.google/sre-book/service-level-objectives/)
- [Implementing SLOs (Google SRE workbook)](https://sre.google/workbook/implementing-slos/)
- [Managing incidents (Google SRE book)](https://sre.google/sre-book/managing-incidents/)
- [Postmortem culture: learning from failure (Google SRE book)](https://sre.google/sre-book/postmortem-culture/)
- [Alerting on SLOs: burn rates and multiwindow alerts (Google SRE workbook)](https://sre.google/workbook/alerting-on-slos/)
