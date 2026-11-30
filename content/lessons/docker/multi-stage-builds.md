## Build in one stage, ship in another

Build in one stage, ship only the output:

```dockerfile
FROM golang:1.22 AS build
WORKDIR /src
COPY . .
RUN CGO_ENABLED=0 go build -o /app

FROM gcr.io/distroless/static
COPY --from=build /app /app
USER nonroot
ENTRYPOINT ["/app"]
```

## Why smaller images matter

Smaller images mean faster pulls and a smaller attack surface. Scan with `docker scout` or `trivy`.