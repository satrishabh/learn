## Serve models

| Pattern | When |
|---|---|
| Batch scoring | nightly predictions written to a table |
| REST API | low-latency per-request predictions |
| Streaming | score events from Kafka in real time |
| Embedded / edge | model ships inside the app or device |

## A simple REST service

A simple REST service:

```python
from fastapi import FastAPI
import mlflow.pyfunc, pandas as pd

app = FastAPI()
model = mlflow.pyfunc.load_model('models:/churn-model@champion')

@app.post('/predict')
def predict(rows: list[dict]):
    return {'scores': model.predict(pd.DataFrame(rows)).tolist()}
```

At scale use KServe, Seldon, BentoML, Ray Serve, SageMaker, Vertex AI, Azure ML or Snowflake Model Registry. Use shadow deployments and A/B tests before full rollout.