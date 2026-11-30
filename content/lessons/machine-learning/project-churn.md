## Churn prediction project

Build a complete supervised ML project.

1. **Frame the problem**: predict which learners will stop in the next 30 days (binary classification)
2. **Features**: lessons completed per week, days since last activity, topics started vs finished
3. **Split by time**, not randomly, to avoid leaking the future
4. **Baseline**: logistic regression
5. **Improve**: gradient boosting

```python
from sklearn.ensemble import HistGradientBoostingClassifier
from sklearn.metrics import classification_report, roc_auc_score

model = HistGradientBoostingClassifier(max_iter=300, learning_rate=0.05)
model.fit(X_train, y_train)
proba = model.predict_proba(X_test)[:, 1]
print('AUC', roc_auc_score(y_test, proba))
print(classification_report(y_test, proba > 0.5))
```

## Explain and act

6. **Explain** with SHAP values
7. **Choose a threshold** based on business cost, not 0.5 by default
8. **Deploy and monitor** (see the MLOps roadmap)