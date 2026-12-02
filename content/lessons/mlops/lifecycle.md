**Baseline:** Python 3.10 or later; the worked example uses only the standard library. **Prerequisites:** you have trained a simple model in a notebook, and you know basic Git.

## What you will learn
- the stages a model goes through, from data to production and back;
- why models fail after the notebook, and what MLOps adds to DevOps;
- how to make a training run reproducible, the habit the rest of this topic builds on.

## The lifecycle
A model is not finished when it scores well in a notebook. It runs in a loop:

1. **Data**: collect, clean and label. Version the data, because the model is a product of it.
2. **Experiment**: try features, algorithms and parameters. Record every run.
3. **Train**: an automated pipeline turns versioned data and code into a model.
4. **Validate and register**: compare with the current production model, then store the approved version in a **model registry**.
5. **Deploy**: as a batch job, an online API or a streaming consumer.
6. **Monitor**: watch the inputs, the predictions and, once labels arrive, accuracy.
7. **Retrain** when monitoring shows the model has decayed, and go round again.

## Why ML needs more than DevOps
In ordinary software, the code defines the behaviour. In ML, behaviour comes from **code plus data plus parameters**, and that creates failure modes DevOps alone doesn't cover:
- **Silent failure.** A broken model still returns predictions, just worse ones. Nothing crashes, so you need data and quality monitoring, not just uptime checks.
- **Training-serving skew.** Features computed one way in the training notebook and another way in production give wrong predictions with no error. Share the feature code between training and serving.
- **Irreproducibility.** "Which data and settings produced the model in production?" has no answer unless every run was recorded.
- **Decay.** The world changes: user behaviour, prices, a new app. A model that was right last quarter drifts out of date.

**MLOps** applies DevOps practices (version control, automation, CI/CD, monitoring) to all three inputs: code, data and models.

| Practice | Typical tools |
|---|---|
| Data versioning | DVC, lakeFS, table formats with time travel (Delta Lake, Apache Iceberg) |
| Experiment tracking and model registry | MLflow (next lesson), Weights & Biases |
| Pipelines | Airflow, Kubeflow Pipelines, cloud ML pipelines |
| Serving and monitoring | covered in the later lessons of this topic |

## Maturity levels
Google's MLOps guide describes three levels:
- **Level 0, manual**: notebooks, hand-copied model files, rare releases. Fine for a first model.
- **Level 1, pipeline automation**: training runs as a pipeline, so retraining on new data is routine and repeatable.
- **Level 2, CI/CD for pipelines**: changes to the pipeline code itself are tested and deployed automatically.

Don't jump to level 2. Move up when manual steps become the thing that slows you down or causes incidents.

## Worked example
Reproducibility starts with recording a fingerprint of the data, the parameters and the results of every run. This example trains a one-parameter churn "model" on synthetic data. Save as `lifecycle.py` and run `python lifecycle.py`.

```python
import hashlib
import json
import random


def make_data(seed=1, n=400):
    """Synthetic churn data: (weekly_minutes, churned). Less use, more churn."""
    rng = random.Random(seed)
    rows = []
    for _ in range(n):
        minutes = rng.randint(0, 300)
        churned = int(rng.random() < (0.8 if minutes < 60 else 0.15))
        rows.append((minutes, churned))
    return rows


def fingerprint(rows):
    """A content hash: identical data gives an identical id."""
    canonical = "\n".join(f"{m},{c}" for m, c in rows).encode()
    return hashlib.sha256(canonical).hexdigest()[:12]


def train(rows, candidates):
    """'Model' = a threshold: predict churn when minutes < threshold."""
    def accuracy(t, data):
        return sum((m < t) == bool(c) for m, c in data) / len(data)
    return max(candidates, key=lambda t: accuracy(t, rows)), accuracy


def run(rows, seed=42, candidates=range(10, 200, 10)):
    shuffled = rows[:]
    random.Random(seed).shuffle(shuffled)            # the split depends on the seed
    train_rows, test_rows = shuffled[:300], shuffled[300:]
    threshold, accuracy = train(train_rows, candidates)
    return {
        "data": fingerprint(rows),
        "params": {"split_seed": seed, "candidates": [candidates.start, candidates.stop, candidates.step]},
        "model": {"threshold": threshold},
        "metrics": {"test_accuracy": round(accuracy(threshold, test_rows), 3)},
    }


rows = make_data()
first, second = run(rows), run(rows)
print(json.dumps(first))
print("same inputs, same record:", first == second)

rows_v2 = rows[:]
rows_v2[0] = (rows_v2[0][0], 1 - rows_v2[0][1])      # someone fixes one label
print(json.dumps(run(rows_v2)))
print(json.dumps(run(rows, seed=7)))
```

Expected output:

```text
{"data": "0498df6d13a4", "params": {"split_seed": 42, "candidates": [10, 200, 10]}, "model": {"threshold": 50}, "metrics": {"test_accuracy": 0.78}}
same inputs, same record: True
{"data": "75670f46fa4f", "params": {"split_seed": 42, "candidates": [10, 200, 10]}, "model": {"threshold": 50}, "metrics": {"test_accuracy": 0.78}}
{"data": "0498df6d13a4", "params": {"split_seed": 7, "candidates": [10, 200, 10]}, "model": {"threshold": 60}, "metrics": {"test_accuracy": 0.8}}
```

Fixing one label gave the same model and accuracy, but the fingerprint changed, so the record still shows that the data is different. Changing only the split seed changed the model and the score. Without the seed in the record, nobody could reproduce the 0.8.

## Practice and self-review
1. Remove the seed from `random.Random(seed)` so the split is random. Run twice. What breaks?
2. Add the Python version (`platform.python_version()`) and a code version (a Git commit hash) to the record. Why do both matter?
3. List where each lifecycle stage happens for a model you know, and who owns it.
4. Give an example of training-serving skew for a "weekly minutes" feature.

## References
- [Google Cloud: MLOps continuous delivery and automation pipelines in machine learning](https://cloud.google.com/architecture/mlops-continuous-delivery-and-automation-pipelines-in-machine-learning)
- [DVC documentation](https://dvc.org/doc)
- [MLflow documentation](https://mlflow.org/docs/latest/)
