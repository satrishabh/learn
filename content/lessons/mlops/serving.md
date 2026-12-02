**Baseline:** MLflow 3.18 on Python 3.10 or later, plus `curl`. **Prerequisites:** "Experiment tracking and registry with MLflow" in this topic. The worked example serves the `churn-model` registered there.

## What you will learn
- the four serving patterns, and how to choose between them;
- what a production prediction service must do beyond calling `predict`;
- how to roll out a new model version safely;
- how to serve a registered MLflow model over HTTP and call it.

## Choose the pattern by how fresh predictions must be
| Pattern | How it works | Choose it when |
|---|---|---|
| Batch scoring | A scheduled job scores every row and writes the results to a table | Predictions can be hours old: nightly churn scores, weekly recommendations |
| Online (REST or gRPC) | A service scores each request as it arrives | A user or system waits for the answer: fraud checks, search ranking |
| Streaming | A consumer scores events from Kafka or a similar log as they flow | Events need scoring within seconds, but nobody waits on a request |
| Embedded or edge | The model ships inside the app or device | No network, strict latency or privacy: on-device keyboards, cameras |

Start with batch if you can. It is the simplest to run, retry and audit, and the app just reads a table. For the sarvaikam progress-service, a nightly "likely to stop learning" score is a batch job. A "which lesson next" suggestion shown on page load needs online serving.

## What an online service must do
- **Load the model once**, at start-up, by a registry alias such as `models:/churn-model@champion`. Never load it per request.
- **Validate input** against the model's signature, and return a 4xx error with a clear message. A model given the wrong columns can still return a confident number.
- **Expose health checks** for the load balancer or Kubernetes, and report which model version is loaded. Log that version with every prediction, so you can trace a bad prediction back to its model.
- **Avoid training-serving skew.** Compute features with the same code in training and serving, or read them from a feature store that serves both.
- **Meet a latency budget.** Measure p95 and p99, not the average. Keep replicas stateless so you can scale them horizontally, and set timeouts.

## Roll out safely
- **Shadow**: the new version receives a copy of live traffic, but its answers are only logged. Compare them with the current model at no risk to users.
- **Canary**: send a small share of traffic (say 5%) to the new version, watch errors and business metrics, then increase.
- **A/B test**: split users between versions for long enough to measure the business effect.
- **Rollback**: with registry aliases, rollback means pointing `champion` back at the previous version and restarting or reloading the service.

At scale, platforms do this routing and autoscaling for you: KServe and Seldon on Kubernetes, BentoML and Ray Serve, or managed services such as SageMaker, Vertex AI and Azure Machine Learning.

## Worked example
MLflow can serve any pyfunc model as a REST API with `/ping`, `/version` and `/invocations` endpoints. In the folder from the MLflow lesson, start the server:

`MLFLOW_TRACKING_URI=sqlite:///mlflow.db mlflow models serve -m "models:/churn-model@champion" -p 5001 --env-manager local`

`--env-manager local` uses your current Python environment. Without it, MLflow builds a fresh virtual environment from the model's recorded requirements, which is more faithful but slower. (In PowerShell, set `$env:MLFLOW_TRACKING_URI` first.) When it logs "Uvicorn running on http://127.0.0.1:5001", run this in a second terminal:

```bash
curl -s -o /dev/null -w "%{http_code}\n" http://127.0.0.1:5001/ping
curl -s http://127.0.0.1:5001/version; echo
curl -s http://127.0.0.1:5001/invocations -H "Content-Type: application/json" \
  -d '{"inputs": [[0.1, -1.2, 0.3, 0.8, -0.5, 1.1, 0.0, -0.7], [2.0, 0.4, -1.0, 1.5, 0.2, -0.3, 0.9, 1.2]]}'; echo
curl -s http://127.0.0.1:5001/invocations -H "Content-Type: application/json" \
  -d '{"inputs": [[0.1, -1.2]]}'; echo
```

Expected output:

```text
200
3.18.0
{"predictions": [0, 0]}
{"error_code": "INVALID_PARAMETER_VALUE", "message": "Failed to predict data '[[ 0.1 -1.2]]'. \nError: Failed to enforce schema of data '[[ 0.1 -1.2]]' with schema '[Tensor('float64', (-1, 8))]'. Error: Shape of input (1, 2) does not match expected shape (-1, 8).", "sqlstate": "KAM01", "error_class": "SCHEMA_ENFORCEMENT_FAILED"}
```

`/version` reports the MLflow version, not the model version, so log the model version yourself. The last request fails with HTTP 400, because the signature inferred from the `input_example` says the model takes rows of 8 floats. `inputs` is one of four accepted request formats; `dataframe_split`, `dataframe_records` and `instances` are the others. Stop the server with Ctrl+C.

## Practice and self-review
1. Send 100 rows in one request, then the same rows as 100 requests, and time both. Why is the single request so much cheaper?
2. Move the `champion` alias to version 1 and restart the server. How could a client tell which version answered?
3. Write a batch job instead: load `models:/churn-model@champion` with `mlflow.pyfunc.load_model`, score a CSV and write a results file with a `model_version` column.
4. Your p50 latency is 20 ms but p99 is 900 ms. List three causes worth checking.

## References
- [MLflow: deploy MLflow models](https://mlflow.org/docs/latest/ml/deployment/)
- [MLflow: deploy a model locally](https://mlflow.org/docs/latest/ml/deployment/deploy-model-locally/)
- [KServe documentation](https://kserve.github.io/website/)
