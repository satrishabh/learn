**Baseline:** Python 3.10 or later, standard library only; Evidently 0.7 for the library snippet. **Prerequisites:** the earlier lessons in this topic, especially "Model serving patterns".

## What you will learn
- the four things to monitor for a model in production, and why uptime is not enough;
- the kinds of drift, and how the population stability index (PSI) and the Kolmogorov–Smirnov (KS) statistic measure it;
- how to set alerts that people act on, and how monitoring closes the loop to retraining.

## What to monitor
A model fails quietly: it keeps returning predictions while they get worse. Watch four layers.

| Layer | Examples | When you know |
|---|---|---|
| Operational | latency (p95, p99), error rate, throughput, memory | Immediately |
| Data quality | missing values, out-of-range values, a new category, a renamed column | Immediately |
| Drift | input and prediction distributions compared with a reference | After enough traffic for a fair sample |
| Performance | accuracy, F1, AUC or a business metric, against real outcomes | Only when labels arrive: days or months later |

Performance is what matters, but labels arrive late. A churn label exists only once a learner has actually left. Drift and data-quality checks are the early warning in the meantime.

## Kinds of drift
- **Data (covariate) drift**: the inputs change. A new mobile app gives shorter sessions, so `weekly_minutes` shifts down.
- **Prediction drift**: the share of positive predictions changes. It is cheap to watch and often the first visible sign.
- **Concept drift**: the link between inputs and outcome changes. The same minutes now mean a different churn risk. Input checks can't see this, only performance can.

Drift is not automatically bad. A holiday dip in usage is real and expected. An alert should trigger investigation, not automatic retraining.

## Measuring drift
Compare a **current** window (last week's inputs) with a **reference** (the training data, or a known-good period).
- **PSI** bins the reference into quantiles and compares each bin's share: PSI = Σ (actual − expected) × ln(actual / expected). A common rule of thumb: below 0.1 is stable, 0.1 to 0.25 worth watching, above 0.25 a significant shift. These are conventions, not laws: calibrate them on your own history.
- **KS statistic (D)** is the largest gap between the two cumulative distributions, from 0 to 1. Its p-value becomes tiny on large samples even for trivial shifts, so judge the size of D, not only significance.

Libraries do this per column. Evidently, for example:

```python
from evidently import Report
from evidently.presets import DataDriftPreset

report = Report([DataDriftPreset()])
result = report.run(current_data=last_week_df, reference_data=train_df)   # pandas DataFrames
result.save_html("drift.html")
```

## Worked example
This computes PSI and KS by hand for one feature, so you can see what the libraries do. Save as `drift.py` and run `python drift.py`.

```python
import bisect
import math
import random

rng = random.Random(3)
# weekly_minutes per learner: training data, a normal week, and a week after
# a mobile app launch that brought shorter, more frequent sessions.
reference = [rng.gauss(120, 40) for _ in range(5_000)]
same_week = [rng.gauss(120, 40) for _ in range(2_000)]
shifted = [rng.gauss(95, 35) for _ in range(2_000)]


def psi(expected, actual, bins=10):
    """Population stability index over quantile bins of the reference data."""
    ref = sorted(expected)
    edges = [ref[int(len(ref) * i / bins)] for i in range(1, bins)]
    def shares(values):
        counts = [0] * bins
        for v in values:
            counts[bisect.bisect_right(edges, v)] += 1
        return [max(c / len(values), 1e-6) for c in counts]   # avoid log(0)
    return sum((a - e) * math.log(a / e) for e, a in zip(shares(expected), shares(actual)))


def ks_statistic(a, b):
    """Largest gap between the two empirical cumulative distributions."""
    a, b = sorted(a), sorted(b)
    return max(abs(bisect.bisect_right(a, x) / len(a) - bisect.bisect_right(b, x) / len(b))
               for x in a + b)


def status(value):                     # common rule of thumb for PSI
    return "stable" if value < 0.1 else "watch" if value < 0.25 else "drift"


for name, current in (("same week", same_week), ("after app launch", shifted)):
    p = psi(reference, current)
    print(f"{name:<17} PSI={p:.3f} ({status(p)})  KS D={ks_statistic(reference, current):.3f}")
```

Expected output:

```text
same week         PSI=0.004 (stable)  KS D=0.014
after app launch  PSI=0.464 (drift)  KS D=0.261
```

The normal week differs from the reference only by sampling noise. After the launch, the two cumulative distributions differ by up to 26 percentage points (D = 0.261), and PSI is far above 0.25.

## Close the loop
1. **Alert** on sustained signals (for example, PSI above 0.25 for three days running), not single spikes. Route alerts to the team that owns the model.
2. **Investigate**: a data bug (a unit changed from minutes to seconds) needs a pipeline fix, not a new model.
3. **Retrain** on recent data through the automated pipeline.
4. **Evaluate** the candidate against the current champion on the same recent test set.
5. **Promote** only if it is better, by moving the registry alias, and keep the old version for rollback.

## Practice and self-review
1. Change the shifted mean from 95 to 115. Where do PSI and D land, and would you alert?
2. Feed `[x / 60 for x in shifted]`, as if a bug sent hours instead of minutes. What does PSI show, and why is retraining the wrong fix?
3. Labels for churn arrive 30 days late. Which two signals would you watch in the meantime?
4. Write an alert rule for prediction drift that avoids paging someone for a single noisy day.

## References
- [Evidently documentation](https://docs.evidentlyai.com/)
- [SciPy: ks_2samp](https://docs.scipy.org/doc/scipy/reference/generated/scipy.stats.ks_2samp.html)
- [Prometheus: alerting rules](https://prometheus.io/docs/prometheus/latest/configuration/alerting_rules/)
