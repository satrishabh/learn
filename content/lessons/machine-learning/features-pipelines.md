**Baseline:** Python 3.15, scikit-learn 1.9, pandas 3.1, NumPy 2.5. **Prerequisites:** "Evaluation and overfitting" in this topic, and basic pandas.

## What you will learn
How to turn raw columns into useful features, and how a scikit-learn pipeline keeps preprocessing free of data leakage.

## Features carry the signal
Models only see numbers. Feature engineering turns raw data into numbers that expose the pattern:

- **Scale** numeric columns so large units do not dominate. Linear and nearest-neighbour models need this; trees do not.
- **Encode** categories. One-hot encoding turns `plan` into one 0/1 column per value.
- **Derive** features from domain knowledge, such as days since last activity.
- **Impute** missing values, optionally with a was-missing flag.

## Leakage, and how pipelines prevent it
**Data leakage** means information from evaluation data reaches training. A common case: you fit a scaler on the whole dataset, then cross-validate. The scaler's statistics already include the validation rows, so scores look better than production will be. Another case is a feature known only after the outcome, such as "cancellation reason".

A `Pipeline` chains preprocessing and a model into one estimator. Inside `cross_val_score`, each fold fits the scaler and encoder on its own training rows only. You also ship one object, so production applies the same transformations as training. `ColumnTransformer` sends different columns to different steps.

## Worked example
```python
import numpy as np
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import cross_val_score
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler

rng = np.random.default_rng(0)
n = 1000
df = pd.DataFrame({
    "lessons_per_week": rng.poisson(3, n),
    "days_since_active": rng.integers(0, 60, n),
    "plan": rng.choice(["free", "pro", "team"], n),
})
risk = 0.06 * df["days_since_active"] - 0.5 * df["lessons_per_week"] + (df["plan"] == "free")
y = (risk + rng.normal(0, 1, n) > 1).astype(int)

prep = ColumnTransformer([
    ("num", StandardScaler(), ["lessons_per_week", "days_since_active"]),
    ("cat", OneHotEncoder(handle_unknown="ignore"), ["plan"]),
])
model = Pipeline([("prep", prep), ("clf", LogisticRegression(max_iter=1000))])

print(cross_val_score(model, df, y, cv=5, scoring="roc_auc").mean().round(3))
model.fit(df, y)
new = pd.DataFrame({"lessons_per_week": [1], "days_since_active": [45], "plan": ["enterprise"]})
print(model.predict_proba(new)[:, 1].round(2))
```

Expected output:

```text
0.907
[0.93]
```

You should see a ROC-AUC near 0.907 and a churn probability near 0.93 for the new user. The unseen plan `"enterprise"` becomes all zeros instead of an error, because of `handle_unknown="ignore"`.

For tabular data, gradient boosting (`HistGradientBoostingClassifier`, XGBoost or LightGBM) is a strong next step. Log each experiment's settings and scores with a tracker such as MLflow.

## Practice and self-review
1. Swap in `HistGradientBoostingClassifier`. Does ROC-AUC change?
2. Write the leaky version: fit `StandardScaler` on the two numeric columns of the whole `df` before
   cross-validation. Why is it wrong even if the score barely moves?
3. Add `inactive = days_since_active > 30` as a feature and compare scores.

## References
- [scikit-learn: pipelines and composite estimators](https://scikit-learn.org/stable/modules/compose.html)
- [scikit-learn: common pitfalls and data leakage](https://scikit-learn.org/stable/common_pitfalls.html)
