## One standard for telemetry

**OpenTelemetry (OTel)** is the vendor-neutral standard for traces, metrics and logs.

- **Java**: attach the agent with zero code changes: `java -javaagent:opentelemetry-javaagent.jar -jar app.jar`
- **Node**: `@opentelemetry/sdk-node` with auto-instrumentations
- **Go**: `go.opentelemetry.io/otel` with `otelhttp` middleware

```bash
OTEL_SERVICE_NAME=content-service
OTEL_EXPORTER_OTLP_ENDPOINT=http://otel-collector:4317
```

## The collector

The **OTel Collector** receives data and exports it to backends: Jaeger or Tempo (traces), Prometheus (metrics), Loki or Elasticsearch (logs), or commercial tools like Datadog and Grafana Cloud.

Trace context propagates automatically through HTTP headers (`traceparent`).