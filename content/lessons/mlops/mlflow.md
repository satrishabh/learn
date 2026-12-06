**Baseline:** MLflow 3.18 and scikit-learn 1.9 on Python 3.10 or later (`pip install mlflow scikit-learn`). **Prerequisites:** "The ML lifecycle and why MLOps" in this topic, and basic scikit-learn.

## What you will learn
- how MLflow records experiments, runs, parameters, metrics and models;
- how to log a scikit-learn model with a signature, and register it as a version;
- how aliases replace the old stages for promoting a model;
- the traps: where the data goes by default, and the skops format.

## Tracking: experiments and runs
An **experiment** groups related **runs**, such as "churn". Each run records:
- **parameters**: the inputs you chose (`max_depth=8`);
- **metrics**: the numbers you got (`f1=0.81`), optionally per step;
- **artifacts**: files such as plots, and logged **models**;
- tags such as the source file, the user and, if the code is in a Git repository, the commit, which MLflow fills in automatically.

The fluent API is the usual entry point: `mlflow.set_experiment()`, then `with mlflow.start_run():` and `log_param`, `log_params`, `log_metric` and `log_model` inside the block.

**Where does it go?** In MLflow 3.18, with no tracking URI set, runs go to a SQLite file, `mlflow.db`, in the current directory, and artifacts to `./mlruns`. There is one exception: if `./mlruns` already holds runs from an older MLflow that stored them as files, MLflow picks that file store instead, and 3.18 then stops with an error saying the file backend is in maintenance mode. Setting `MLFLOW_ALLOW_FILE_STORE=true` makes it keep writing to the old files; `mlflow migrate-filestore --source . --target sqlite:///mlflow.db` moves them into SQLite. That's fine on a laptop, but a team needs a shared **tracking server** (`mlflow server`) with a database backend and object storage for artifacts. Point clients at it with `mlflow.set_tracking_uri()` or the `MLFLOW_TRACKING_URI` environment variable. Set the URI explicitly, as the example does, so runs never land in a surprise location.

## Logging models
`mlflow.sklearn.log_model(model, name="model", ...)` saves the model in two **flavours**: the native scikit-learn one, and the generic `python_function` (**pyfunc**) one that any MLflow tool can load and serve. In MLflow 3 the model's name argument is `name`; older examples pass `artifact_path`.

Pass an `input_example`. MLflow stores it and infers a **signature**: the column types and shape the model accepts. Serving then rejects malformed input with a clear error, instead of returning nonsense.

**The skops trap.** Outside Databricks, MLflow 3.18 saves scikit-learn models in the **skops** format, which is safer to load than pickle. skops refuses to load types it hasn't been told to trust. Tree models such as `RandomForestClassifier` need `skops_trusted_types=["sklearn.tree._tree.Tree"]`, or `log_model` fails. Trust only types you have reviewed, for models you created.

## The model registry and aliases
Passing `registered_model_name="churn-model"` registers the logged model as a new **version** (1, 2, 3 ...) of a named model. To mark which version production should use, set an **alias**, such as `champion`, and load it by alias:

```python
mlflow.pyfunc.load_model("models:/churn-model@champion")
```

Promotion then means moving the alias. Serving code never changes, and rollback is moving the alias back. The older **stages** (Staging, Production, Archived) are deprecated since MLflow 2.9; use aliases and tags instead.

## Worked example
This trains two random forests on synthetic churn-like data, registers both, and promotes the better one. Save as `track.py` and run `python track.py` in an empty folder.

```python
import mlflow
from mlflow import MlflowClient
from sklearn.datasets import make_classification
from sklearn.ensemble import RandomForestClassifier
from sklearn.metrics import f1_score
from sklearn.model_selection import train_test_split

mlflow.set_tracking_uri("sqlite:///mlflow.db")
mlflow.set_experiment("churn")

# Synthetic stand-in for churn data: 8 features, about 20% positives.
X, y = make_classification(n_samples=2000, n_features=8, weights=[0.8], random_state=42)
X_train, X_test, y_train, y_test = train_test_split(
    X, y, test_size=0.25, stratify=y, random_state=42)

for max_depth in (2, 8):
    params = {"n_estimators": 100, "max_depth": max_depth, "random_state": 42}
    with mlflow.start_run(run_name=f"rf-depth-{max_depth}"):
        model = RandomForestClassifier(**params).fit(X_train, y_train)
        f1 = f1_score(y_test, model.predict(X_test))
        mlflow.log_params(params)
        mlflow.log_metric("f1", f1)
        info = mlflow.sklearn.log_model(
            model, name="model", input_example=X_train[:2],
            registered_model_name="churn-model",
            skops_trusted_types=["sklearn.tree._tree.Tree"])
        print(f"depth={max_depth} f1={f1:.3f} version={info.registered_model_version}")

best = mlflow.search_runs(experiment_names=["churn"],
                          order_by=["metrics.f1 DESC"], max_results=1)
run_id = best.loc[0, "run_id"]
client = MlflowClient()
version = client.search_model_versions(f"run_id = '{run_id}'")[0].version
client.set_registered_model_alias("churn-model", "champion", version)
print("champion is version", client.get_model_version_by_alias("churn-model", "champion").version)

champion = mlflow.pyfunc.load_model("models:/churn-model@champion")
print("predictions:", champion.predict(X_test[:5]).tolist(), "labels:", y_test[:5].tolist())
```

Expected output (MLflow's own log lines, such as "Created version '1' of model 'churn-model'", are left out):

```text
depth=2 f1=0.802 version=1
depth=8 f1=0.812 version=2
champion is version 2
predictions: [0, 0, 0, 1, 0] labels: [0, 0, 0, 1, 0]
```

Now run `mlflow ui --backend-store-uri sqlite:///mlflow.db` in the same folder and open http://127.0.0.1:5000. Compare the two runs side by side, and find the `champion` alias on the registered model's page.

## Practice and self-review
1. Remove `skops_trusted_types` and run again in a fresh folder. Read the error. Why does MLflow refuse?
2. Add a third run with `max_depth=None`. Does the alias move? Should promotion be automatic on F1 alone?
3. Log the confusion matrix as a JSON artifact with `mlflow.log_dict()`.
4. Roll back: point `champion` at version 1 without retraining. What does the serving code need to change?

## References
- [MLflow Tracking](https://mlflow.org/docs/latest/ml/tracking/)
- [MLflow Model Registry](https://mlflow.org/docs/latest/ml/model-registry/)
- [MLflow scikit-learn flavour](https://mlflow.org/docs/latest/ml/traditional-ml/sklearn/)
