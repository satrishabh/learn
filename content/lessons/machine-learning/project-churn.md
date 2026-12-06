**Baseline:** Python 3.15, scikit-learn 1.9, pandas 3.1, NumPy 2.5. **Prerequisites:** every earlier lesson in this topic, especially evaluation and pipelines.

## What you will learn
You will run a whole project for Sarvaikam: predict which learners will go quiet next month, so the team can send a
nudge first. You will frame the problem, build a dataset that doesn't leak the future, choose a model on a
validation period, set the threshold from costs, and explain what drives the model.

## Frame the problem before touching data
Write down four things first:
- **The decision**: each month-end, choose which learners get an outreach email.
- **The label**: "churned" means no lesson activity in the 30 days after the snapshot. Be exact.
- **The prediction point**: features may only use data known at the snapshot date.
- **The costs**: here a missed churner costs 50 and an email costs 5. Agree real numbers with the business.

## Don't leak the future
Each row is one learner at one month-end, with features from progress-service events up to that date. Two leaks
ruin churn projects:
- **Feature leaks**: a field such as "cancellation reason" is only known after the outcome. Production never has
  it, so the live model does worse than your test.
- **Split leaks**: a random split trains on March and tests on February, and puts the same learner on both sides.

So **split by time**. Train on the oldest months, make every choice on the next month, and report once on the
newest month. That mimics production, where you always predict a month you haven't seen.

## Model, threshold and explanation
Start with a **baseline**, scaled logistic regression in a pipeline. Then try `HistGradientBoostingClassifier`,
which handles non-linear effects and pandas `category` columns natively. Keep it only if it wins on validation.

Churn is the minority class, so report **PR-AUC** (average precision) next to ROC-AUC. Set the threshold from
costs, not the default 0.5: lower thresholds miss fewer churners but send more emails.
`TunedThresholdClassifierCV` can search for a threshold with cross-validation.

**Permutation importance** shuffles one feature at a time on held-out data and measures the drop in score. It works
for any model. But when two features are correlated, each can look less important than it is, because the model
still sees the other when one is shuffled. The third-party SHAP library explains single predictions.

To ship, save the whole fitted pipeline as one artefact. Then monitor input drift and the share of learners
flagged. Labels arrive 30 days late, so true accuracy lags a month. The MLOps topic covers this in depth.

## Worked example
The data is synthetic, shaped like a progress-service export, with a known pattern: activity matters, and more than
30 days away matters extra. Save as `churn.py` and run it.

```python
import numpy as np
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import HistGradientBoostingClassifier
from sklearn.inspection import permutation_importance
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import average_precision_score, roc_auc_score
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler

# One row per learner per month-end snapshot (months 1-6). Label: inactive for the next 30 days.
rng = np.random.default_rng(42)
n = 9000
df = pd.DataFrame({
    "month": rng.integers(1, 7, n),
    "lessons_per_week": rng.poisson(3, n),
    "days_since_active": rng.integers(0, 45, n),
    "topics_started": rng.integers(1, 8, n),
    "plan": pd.Categorical(rng.choice(["free", "pro", "team"], n, p=[0.6, 0.3, 0.1])),
})
df["topics_finished"] = rng.binomial(df["topics_started"], 0.4)
logit = (-1.5 + 0.05 * df.days_since_active + 1.5 * (df.days_since_active > 30)
         - 0.45 * df.lessons_per_week - 0.4 * df.topics_finished + 0.8 * (df.plan == "free"))
df["churned"] = (rng.random(n) < 1 / (1 + np.exp(-logit))).astype(int)

# Split by time: train on months 1-4, choose on month 5, report once on month 6.
features = ["lessons_per_week", "days_since_active", "topics_started", "topics_finished", "plan"]
split = {"train": df.month <= 4, "valid": df.month == 5, "test": df.month == 6}
X = {k: df.loc[m, features] for k, m in split.items()}
y = {k: df.loc[m, "churned"] for k, m in split.items()}
print({k: len(v) for k, v in y.items()}, f"churn rate {df.churned.mean():.3f}")

prep = ColumnTransformer([("num", StandardScaler(), features[:-1]),
                          ("cat", OneHotEncoder(handle_unknown="ignore"), ["plan"])])
models = {"logistic": Pipeline([("prep", prep), ("clf", LogisticRegression(max_iter=1000))]),
          "boosting": HistGradientBoostingClassifier(learning_rate=0.05, max_iter=200, random_state=0)}
pr_auc = {}
for name, model in models.items():
    p = model.fit(X["train"], y["train"]).predict_proba(X["valid"])[:, 1]
    pr_auc[name] = average_precision_score(y["valid"], p)
    print(f"{name:9} valid ROC-AUC {roc_auc_score(y['valid'], p):.3f}  PR-AUC {pr_auc[name]:.3f}")
model = models[max(pr_auc, key=pr_auc.get)]

def cost(y_true, proba, t):            # a missed churner costs 50, an email costs 5
    flagged = proba >= t
    missed = int(((~flagged) & (y_true == 1)).sum())
    return 50 * missed + 5 * int(flagged.sum()), int(flagged.sum()), missed

p_valid = model.predict_proba(X["valid"])[:, 1]
for t in (0.05, 0.1, 0.2, 0.3, 0.5):
    print("threshold %.2f: cost %5d  flagged %4d  missed %3d" % (t, *cost(y["valid"], p_valid, t)))

p_test = model.predict_proba(X["test"])[:, 1]         # the one-time final check
print(f"test ROC-AUC {roc_auc_score(y['test'], p_test):.3f}, cost at 0.10: {cost(y['test'], p_test, 0.1)[0]}")

imp = permutation_importance(model, X["valid"], y["valid"], scoring="roc_auc", n_repeats=5, random_state=0)
for score, name in sorted(zip(imp.importances_mean, features), reverse=True)[:3]:
    print(f"importance {name:18} {score:.3f}")
```

Expected output:

```text
{'train': 6056, 'valid': 1481, 'test': 1463} churn rate 0.274
logistic  valid ROC-AUC 0.835  PR-AUC 0.675
boosting  valid ROC-AUC 0.828  PR-AUC 0.669
threshold 0.05: cost  6790  flagged 1228  missed  13
threshold 0.10: cost  6410  flagged  992  missed  29
threshold 0.20: cost  6445  flagged  729  missed  56
threshold 0.30: cost  7425  flagged  555  missed  93
threshold 0.50: cost 10520  flagged  314  missed 179
test ROC-AUC 0.832, cost at 0.10: 6095
importance days_since_active  0.233
importance lessons_per_week   0.056
importance topics_finished    0.035
```

On validation, logistic regression beats boosting slightly, so it is chosen: test the fancy model, don't assume it.
At the default 0.5 threshold it misses 179 churners and costs 10,520; at 0.10 it costs 6,410. On the untouched test
month, the chosen model behaves much as on validation, and that is the number you report. Days since last activity
dominates, as built into the data. Other library versions may differ in the last digit.

## Practice and self-review
1. Replace the time split with a random 80/20 split. Why can't you trust that score on real data, even if it barely
   moves here?
2. Change the costs to 20 per missed churner and 5 per email. Which threshold wins now?
3. Add the leaky feature `active_next_month = 1 - churned`. What happens to ROC-AUC, and how would you catch it?
4. Try thresholds from 0.05 to 0.20 in steps of 0.01 on months 5 and 6. Is the best one stable?
5. Write the paragraph you would send the team: what the model does, its expected cost and its limits.

## References
- [scikit-learn: tuning the decision threshold](https://scikit-learn.org/stable/modules/classification_threshold.html)
- [scikit-learn: permutation feature importance](https://scikit-learn.org/stable/modules/permutation_importance.html)
- [scikit-learn: histogram-based gradient boosting](https://scikit-learn.org/stable/modules/ensemble.html)
