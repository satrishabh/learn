**Baseline:** Python 3.15, scikit-learn 1.9. **Prerequisites:** "What is machine learning?" in this topic: features, labels and why you hold data back.

## What you will learn
You will train and use a real classifier with scikit-learn. You will see how data is laid out as `X` and `y`, how
every scikit-learn model shares the same `fit` and `predict` methods, why you split before you train, and why a
model that knows nothing comes first.

## Data as X and y
scikit-learn expects a table of numbers:
- `X` is a 2-D array with one **row per example** and one **column per feature**. Its shape is
  `(n_samples, n_features)`.
- `y` is a 1-D array with one label per row of `X`.

The iris dataset ships with scikit-learn. It has 150 flowers, 50 of each of three species. Each flower has four
measurements in centimetres: sepal length and width, and petal length and width. The label is 0, 1 or 2 for
setosa, versicolor and virginica. It is tiny and clean, so it is good for learning the workflow. Real data needs the
cleaning and feature work covered later in this topic.

A common trap is passing one example as a 1-D list. `predict` wants a 2-D input even for a single flower, so write
`[[6.1, 2.8, 4.7, 1.2]]`, not `[6.1, 2.8, 4.7, 1.2]`.

## One API for every model
Every scikit-learn model is an **estimator** with the same shape:
- You set **hyperparameters** in the constructor, such as `KNeighborsClassifier(n_neighbors=5)`. You choose these.
- `fit(X, y)` learns from data. Learned values go in attributes ending in `_`, such as `classes_`.
- `predict(X)` returns labels. Classifiers also have `predict_proba(X)`: one probability per class.
- `score(X, y)` returns a default metric. For classifiers it is **accuracy**, the share of correct predictions.

Because the API is shared, swapping `KNeighborsClassifier` for `RandomForestClassifier(random_state=0)` is a
one-line change. Learn the workflow once and it works for every model.

This lesson uses **k-nearest neighbours** (k-NN). To classify a flower, it finds the 5 most similar training
flowers and takes a majority vote. It is easy to explain and fine for small data. Its "training" only stores the
rows; the work happens at prediction time.

## Split first, then train
A model must be judged on data it never saw during training. `train_test_split` holds some rows back:
- `test_size=0.25` keeps a quarter for testing.
- `stratify=y` keeps the same mix of classes in both parts. Without it, a small test set can be lopsided.
- `random_state=0` fixes the shuffle, so you get the same split every run.

Two traps catch beginners. Scoring on the training rows rewards memorising, so it looks better than reality. And
fitting anything on the test rows leaks them into training, so the test score stops being honest.

## Start with a baseline
Before you trust a score, compare it with a model that knows nothing. `DummyClassifier(strategy="most_frequent")`
always predicts the most common training class. If your model can't clearly beat it, suspect the data, the
features or the code before you celebrate.

## Worked example
Save as `first_model.py` and run `python first_model.py`.

```python
from sklearn.datasets import load_iris
from sklearn.dummy import DummyClassifier
from sklearn.model_selection import train_test_split
from sklearn.neighbors import KNeighborsClassifier

iris = load_iris()
X, y = iris.data, iris.target
print("X:", X.shape, "y:", y.shape)

X_tr, X_te, y_tr, y_te = train_test_split(
    X, y, test_size=0.25, stratify=y, random_state=0)

baseline = DummyClassifier(strategy="most_frequent").fit(X_tr, y_tr)
print("baseline accuracy:", round(baseline.score(X_te, y_te), 3))

model = KNeighborsClassifier(n_neighbors=5).fit(X_tr, y_tr)
print("train accuracy:", round(model.score(X_tr, y_tr), 3))
print("test accuracy: ", round(model.score(X_te, y_te), 3))

new_flower = [[6.1, 2.8, 4.7, 1.2]]       # sepal length, sepal width, petal length, petal width (cm)
print("prediction:", iris.target_names[model.predict(new_flower)[0]])
print("probabilities:", model.predict_proba(new_flower).round(2))

for seed in range(5):                      # same model, different shuffles
    a_tr, a_te, b_tr, b_te = train_test_split(
        X, y, test_size=0.25, stratify=y, random_state=seed)
    print("seed", seed, round(KNeighborsClassifier().fit(a_tr, b_tr).score(a_te, b_te), 3))
```

Expected output:

```text
X: (150, 4) y: (150,)
baseline accuracy: 0.316
train accuracy: 0.955
test accuracy:  1.0
prediction: versicolor
probabilities: [[0. 1. 0.]]
seed 0 1.0
seed 1 0.947
seed 2 1.0
seed 3 0.947
seed 4 0.974
```

The baseline gets 12 of the 38 test flowers right by always guessing the same species. k-NN gets all 38 on this
split. The probabilities `[0. 1. 0.]` mean all 5 nearest neighbours were versicolor.

The loop at the end matters most. The same model scores between 0.947 and 1.0 depending only on the shuffle. With 38
test rows, one mistake moves accuracy by 2.6 points. The next lesson, "Evaluation and overfitting", replaces this
single noisy number with cross-validation and better metrics.

## Practice and self-review
1. Swap in `RandomForestClassifier(random_state=0)` from `sklearn.ensemble`. Which lines change?
2. Try `n_neighbors=1` and `n_neighbors=50`. What happens to train and test accuracy, and why?
3. Remove `stratify=y`, then print `np.bincount(y_te)` for a few seeds (add `import numpy as np` first). What
   changes?
4. Call `model.predict([6.1, 2.8, 4.7, 1.2])`. Read the error, then fix the call.
5. Explain in one sentence why the train accuracy is not the number to report.

## References
- [scikit-learn: getting started](https://scikit-learn.org/stable/getting_started.html)
- [train_test_split](https://scikit-learn.org/stable/modules/generated/sklearn.model_selection.train_test_split.html)
- [Nearest neighbours](https://scikit-learn.org/stable/modules/neighbors.html)
- [DummyClassifier](https://scikit-learn.org/stable/modules/generated/sklearn.dummy.DummyClassifier.html)
