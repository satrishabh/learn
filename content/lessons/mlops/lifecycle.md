## The ML lifecycle

Most ML projects fail after the notebook. MLOps applies DevOps discipline to models:

1. **Data versioning**: DVC, lakeFS, Delta time travel
2. **Experiment tracking**: parameters, metrics, artifacts
3. **Model registry**: versioned, approved models with stages
4. **Automated training pipelines**: reproducible, scheduled
5. **Serving**: batch or real-time
6. **Monitoring**: data drift, prediction drift, performance

## Maturity levels

Maturity goes from manual notebooks, to automated pipelines, to full CI/CD for models with automatic retraining.