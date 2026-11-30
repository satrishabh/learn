## Train a first classifier

```python
from sklearn.datasets import load_iris
from sklearn.model_selection import train_test_split
from sklearn.ensemble import RandomForestClassifier

X, y = load_iris(return_X_y=True)
X_tr, X_te, y_tr, y_te = train_test_split(X, y, test_size=0.2, random_state=42)
model = RandomForestClassifier().fit(X_tr, y_tr)
print(model.score(X_te, y_te))
```

## Read the result

The score is accuracy on data the model did not see during training. Change `random_state` or `test_size` and run again. If the score moves a lot, the estimate is unstable, and you need more data or cross-validation.