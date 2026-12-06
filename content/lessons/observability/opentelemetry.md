**Baseline:** OpenTelemetry Go SDK 1.48 with `otelhttp` 0.73 on Go 1.27, the OpenTelemetry Collector 0.166, and
the Java agent 2.x. **Prerequisites:** the *Metrics, logs and traces* and *Prometheus and Grafana* lessons, and
basic Go or Java.

## What you will learn
How spans form a trace, how context crosses services in the `traceparent` header, how to instrument with little
code, and how to run telemetry through a Collector with sensible sampling.

## Traces, spans and context
A **trace** is the tree of work done for one request. Each node is a **span**: a named, timed operation with a
**trace ID** (shared by the whole tree), its own **span ID**, the span ID of its **parent**, a **kind** (server,
client, internal, producer, consumer), attributes such as `http.response.status_code`, and a status.

When content-service calls auth-service, the client library injects the current context into the request as a
W3C `traceparent` header:

```text
traceparent: 00-<32 hex trace ID>-<16 hex parent span ID>-01
```

The fields are version, trace ID, the caller's span ID and flags (`01` means sampled). The server extracts it and
starts a child span. If any hop drops the header (an uninstrumented HTTP client, a queue, a proxy), the trace
splits in two: the commonest cause of "broken" traces. For queues, copy the context into message headers.

## Instrumenting services
Start with **zero-code** instrumentation, and add manual spans only around work that matters to you.

- **Java (content-service):** start the JVM with `java -javaagent:opentelemetry-javaagent.jar -jar app.jar`. The
  agent instruments Spring MVC, JDBC, HTTP clients and more.
- **Node (auth-service):** `@opentelemetry/sdk-node` with `@opentelemetry/auto-instrumentations-node` patches
  `http`, Express, `pg` and other common libraries.
- **Go (progress-service):** no agent. Wrap handlers and clients with `otelhttp`, as in the worked example.

Every SDK reads the same environment variables:

```bash
OTEL_SERVICE_NAME=content-service
OTEL_RESOURCE_ATTRIBUTES=deployment.environment.name=prod
OTEL_EXPORTER_OTLP_ENDPOINT=http://otel-collector:4318
OTEL_EXPORTER_OTLP_PROTOCOL=http/protobuf
```

Trap: OTLP uses port **4317 for gRPC** and **4318 for HTTP**. The Java agent 2.x defaults to `http/protobuf`, so
pointing it at 4317 makes every export fail, with only a warning in the logs. Set protocol and port together.
Without `OTEL_SERVICE_NAME`, spans arrive as `unknown_service:<process>`.

## The Collector
Send telemetry to an **OpenTelemetry Collector**, not straight to a vendor. Services then know one endpoint, and
you can add processing or a second backend without redeploying them. A pipeline is receivers > processors >
exporters:

```yaml
receivers:
  otlp:
    protocols:
      grpc:
        endpoint: 0.0.0.0:4317
      http:
        endpoint: 0.0.0.0:4318
processors:
  memory_limiter:
    check_interval: 1s
    limit_percentage: 80
    spike_limit_percentage: 20
exporters:
  otlp_grpc/tempo:
    endpoint: tempo:4317
    tls:
      insecure: true
    sending_queue:
      batch: {}
  debug: {}
service:
  pipelines:
    traces:
      receivers: [otlp]
      processors: [memory_limiter]
      exporters: [otlp_grpc/tempo, debug]
```

Check it with `otelcol validate --config=collector.yaml`: a typo such as `limit_percentag` fails with
`'memorylimiter.Config' has invalid keys`. Put `memory_limiter` first, so an overloaded Collector refuses data
instead of crashing. The exporter's `sending_queue` batches and retries. Recent releases name the OTLP exporters
`otlp_grpc` and `otlp_http`, so copy examples from the docs for your version.

**Sampling.** Keeping every trace is expensive. **Head sampling** decides at the first span, for example
`OTEL_TRACES_SAMPLER=parentbased_traceidratio` with `OTEL_TRACES_SAMPLER_ARG=0.1`. `parentbased` makes
downstream services follow the caller's decision, so traces stay whole. **Tail sampling** decides in the Collector
after the trace ends, so it can keep every error and slow trace. It needs the contrib distribution's
`tail_sampling` processor, and all spans of a trace must reach the same Collector instance.

## Worked example
This program plays both sides of a call from a dashboard to progress-service, in one process. Save it as
`main.go` in an empty folder:

```go
package main

import (
	"context"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"

	"go.opentelemetry.io/contrib/instrumentation/net/http/otelhttp"
	"go.opentelemetry.io/otel"
	"go.opentelemetry.io/otel/propagation"
	sdktrace "go.opentelemetry.io/otel/sdk/trace"
	"go.opentelemetry.io/otel/sdk/trace/tracetest"
)

func main() {
	// Keep finished spans in memory so we can print them. A real service
	// would use an OTLP exporter that sends them to a collector.
	recorder := tracetest.NewSpanRecorder()
	tp := sdktrace.NewTracerProvider(sdktrace.WithSpanProcessor(recorder))
	otel.SetTracerProvider(tp)
	otel.SetTextMapPropagator(propagation.TraceContext{}) // W3C traceparent

	// progress-service: an HTTP handler wrapped by otelhttp.
	handler := otelhttp.NewHandler(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		fmt.Println("server received traceparent:", r.Header.Get("traceparent"))
		io.WriteString(w, "ok")
	}), "progress")
	server := httptest.NewServer(handler)
	defer server.Close()

	// The caller: one span for its own work, and an instrumented HTTP client.
	ctx, span := otel.Tracer("dashboard").Start(context.Background(), "load-dashboard")
	client := http.Client{Transport: otelhttp.NewTransport(http.DefaultTransport)}
	req, _ := http.NewRequestWithContext(ctx, http.MethodGet, server.URL+"/progress", nil)
	resp, err := client.Do(req)
	if err != nil {
		panic(err)
	}
	resp.Body.Close()
	span.End()

	for _, s := range recorder.Ended() {
		fmt.Printf("%-15s kind=%-8s trace=%s span=%s parent=%s\n",
			s.Name(), s.SpanKind(), s.SpanContext().TraceID(),
			s.SpanContext().SpanID(), s.Parent().SpanID())
	}
	_ = tp.Shutdown(context.Background())
}
```

Run `go mod init example.com/tracedemo`, then `go mod tidy` to fetch the modules (this lesson used `otel` and
`otel/sdk` v1.48.0 and `otelhttp` v0.73.0), then `go run .`. Expected output (the IDs are random, so yours differ, but the pattern is the same):

```text
server received traceparent: 00-c3060d14e1388bfce8573c5fed15d188-549cc75c57532eca-01
GET             kind=server   trace=c3060d14e1388bfce8573c5fed15d188 span=14fc55e6c9c172e6 parent=549cc75c57532eca
GET             kind=client   trace=c3060d14e1388bfce8573c5fed15d188 span=549cc75c57532eca parent=f31162f3793252d1
load-dashboard  kind=internal trace=c3060d14e1388bfce8573c5fed15d188 span=f31162f3793252d1 parent=0000000000000000
```

All three spans share one trace ID. The header carries the **client** span's ID (`549c...`), and the server span
names it as its parent. `load-dashboard` is the root, so its parent is all zeros. Spans are printed as they end,
innermost first. Both HTTP spans are named `GET`: since `otelhttp` 0.73 the client span is named after the method,
as the HTTP semantic conventions say. Older releases named it `HTTP GET`.

## Practice and self-review
- Remove the `otel.SetTextMapPropagator` line and run again. What does the server receive, and how many traces are
  there now?
- Replace `otelhttp.NewTransport(...)` with `http.DefaultTransport`. Which span disappears, and what happens to the
  server span's trace ID?
- A Spring Boot service with the Java agent sends nothing to `http://otel-collector:4317`. Give two fixes.
- Why must tail sampling route all spans of one trace to the same Collector instance?
- Add the trace ID to a log line in the handler with `trace.SpanContextFromContext(r.Context()).TraceID()`.

## References
- [Context propagation](https://opentelemetry.io/docs/concepts/context-propagation/)
- [OpenTelemetry Go](https://opentelemetry.io/docs/languages/go/)
- [Collector configuration](https://opentelemetry.io/docs/collector/configuration/)
- [W3C Trace Context](https://www.w3.org/TR/trace-context/)
