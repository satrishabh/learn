**Baseline:** Python 3.15, scikit-learn 1.9. **Prerequisites:** "Train your first model" in this topic: splitting data and calling `fit` and `score`.

## What you will learn
How to pick a metric that matches the cost of mistakes, how to estimate performance honestly, and how to spot overfitting.

## Accuracy can lie
If 95% of users never churn, a model that always says "no churn" is 95% accurate and useless. On imbalanced data, measure the minority class directly:

- **Precision**: of the cases you flagged, how many were real?
- **Recall**: of the real cases, how many did you flag?
- **F1**: the harmonic mean of the two.
- **ROC-AUC**: how well the model ranks positives above negatives.

Choose from the cost of errors. Missed fraud is expensive, so favour recall. A spam filter that hides real email annoys people, so favour precision. For regression, use **MAE**, or **RMSE** when large errors should count more: it squares each error before averaging.

## Validate honestly
One split gives one noisy number. **Cross-validation** splits the training data into k folds, then trains k times: each time on k-1 folds, scoring on the one left out. You see the average and the spread. Keep a separate **test set** and use it once, at the end. Tuning against it makes it optimistic.

A model **overfits** when it memorizes training data: the training score is far above the validation score. Add data, regularize, or simplify the model. If both scores are low, it **underfits** and needs better features or more capacity.

## Worked example
```python
from sklearn.datasets import make_classification
from sklearn.dummy import DummyClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import f1_score, recall_score
from sklearn.model_selection import cross_val_score, train_test_split
from sklearn.tree import DecisionTreeClassifier

X, y = make_classification(n_samples=2000, weights=[0.95], class_sep=0.5,
                           flip_y=0.02, random_state=0)
X_tr, X_te, y_tr, y_te = train_test_split(
    X, y, test_size=0.25, stratify=y, random_state=0)

dummy = DummyClassifier(strategy="most_frequent").fit(X_tr, y_tr)
print("dummy:", dummy.score(X_te, y_te), recall_score(y_te, dummy.predict(X_te)))

logreg = LogisticRegression(max_iter=1000)
print(cross_val_score(logreg, X_tr, y_tr, cv=5, scoring="f1").round(2))
print("recall:", recall_score(y_te, logreg.fit(X_tr, y_tr).predict(X_te)))

for depth in (None, 3):
    tree = DecisionTreeClassifier(max_depth=depth, random_state=0).fit(X_tr, y_tr)
    print(depth, f1_score(y_tr, tree.predict(X_tr)), f1_score(y_te, tree.predict(X_te)))
```

Expected output:

```text
dummy: 0.944 0.0
[0.74 0.84 0.69 0.83 0.79]
recall: 0.5714285714285714
None 1.0 0.8135593220338984
3 0.7887323943661971 0.7659574468085106
```

The dummy model scores about 0.94 accuracy with recall 0.0. The five logistic regression F1 scores range from about 0.69 to 0.84, and its test recall is about 0.57. The unlimited tree has F1 1.0 on training data and about 0.81 on test data: that gap is overfitting. With `max_depth=3` the gap almost disappears.

## Practice and self-review
1. Add `class_weight="balanced"` to the logistic regression. How do precision and recall change?
2. Choose `max_depth` with cross-validation on the training set only.
3. Explain why picking `max_depth` by its test score makes the final number optimistic.

## References
- [scikit-learn: metrics and scoring](https://scikit-learn.org/stable/modules/model_evaluation.html)
- [scikit-learn: cross-validation](https://scikit-learn.org/stable/modules/cross_validation.html)
