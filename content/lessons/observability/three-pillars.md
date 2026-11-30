## Metrics, logs and traces

- **Metrics**: numbers over time (request rate, latency, CPU). Cheap; great for alerts
- **Logs**: discrete events with context. Use structured JSON
- **Traces**: one request's path across services, made of spans

## What to measure

What to measure:

- **RED** for services: Rate, Errors, Duration
- **USE** for resources: Utilization, Saturation, Errors
- **Golden signals**: latency, traffic, errors, saturation

Correlate everything with a **trace ID** included in every log line.