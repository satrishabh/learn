## Track experiments with MLflow

```python
import mlflow, mlflow.sklearn
from sklearn.ensemble import RandomForestClassifier
from sklearn.metrics import f1_score

mlflow.set_experiment('churn')
with mlflow.start_run():
    params = {'n_estimators': 300, 'max_depth': 8}
    model = RandomForestClassifier(**params).fit(X_train, y_train)
    mlflow.log_params(params)
    mlflow.log_metric('f1', f1_score(y_test, model.predict(X_test)))
    mlflow.sklearn.log_model(model, 'model', registered_model_name='churn-model')
```

```bash
mlflow ui   # compare runs at http://localhost:5000
```

## Promote a model

Promote a version with an alias (e.g. `champion`) and load it anywhere with `mlflow.pyfunc.load_model('models:/churn-model@champion')`.