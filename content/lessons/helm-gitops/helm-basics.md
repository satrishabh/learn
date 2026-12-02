## Install and use Helm charts

Helm is the package manager for Kubernetes.

```bash
helm repo add bitnami https://charts.bitnami.com/bitnami
helm install cache bitnami/redis --set auth.enabled=false -n sarvaikam
helm list -n sarvaikam
helm upgrade cache bitnami/redis -n sarvaikam --reuse-values --set replica.replicaCount=2
helm rollback cache 1 -n sarvaikam
```

Pass `-n` on every command, because releases belong to a namespace. Without `--reuse-values` (or the same
`--set` flags and values files again), an upgrade starts from the chart's defaults, so `auth.enabled=false` would
quietly be undone. In practice, keep your values in a file and pass `-f values.yaml` every time.

## Write your own chart

Create your own with `helm create mychart`:

```text
mychart/
  Chart.yaml        # name, version, appVersion
  values.yaml       # defaults
  templates/        # Go-templated manifests
```

```yaml
# templates/deployment.yaml
replicas: {{ .Values.replicas }}
image: "{{ .Values.image.repository }}:{{ .Values.image.tag }}"
```

Render locally with `helm template` and lint with `helm lint`.