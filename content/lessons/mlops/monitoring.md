## Monitor models in production

Models decay as the world changes.

- **Data drift**: input distributions shift (compare with PSI or KS tests)
- **Concept drift**: the relationship between inputs and labels changes
- **Performance**: once ground-truth labels arrive, track accuracy/AUC over time
- **Operational**: latency, error rate, throughput

```python
from evidently import Report
from evidently.presets import DataDriftPreset

report = Report([DataDriftPreset()])
report.run(reference_data=train_df, current_data=last_week_df).save_html('drift.html')
```

## Close the loop

Automate: when drift crosses a threshold, trigger the retraining pipeline, evaluate against the champion, and promote only if better.