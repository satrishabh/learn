**Baseline:** Helm 4.3 with chart `apiVersion: v2`, against any current Kubernetes cluster. **Prerequisites:** Kubernetes Deployments and Services, and `kubectl`. The worked example needs no cluster.

## What you will learn
You will install, upgrade and roll back a third-party chart without losing your settings, read a chart's
structure and templates, and create, lint and render a chart for `content-service`.

## Charts, values and releases
Helm is a package manager for Kubernetes. Three words matter:

- A **chart** is a package: templates for Kubernetes manifests, plus default settings. Charts come from an
  HTTP repository (`helm repo add`) or, increasingly, an OCI registry (`oci://...`), the same kind of registry
  that stores images.
- **Values** are the settings. The chart's `values.yaml` holds defaults. You override them with `-f my-values.yaml`
  or `--set key=value`.
- A **release** is one installed copy of a chart, with a name, in a namespace. Every install, upgrade or rollback
  creates a new numbered **revision**. Helm stores each revision as a Secret in the release's namespace, which is
  why `helm history` and `helm rollback` work.

## Working with a release
This uses the small `podinfo` demo chart from an OCI registry:

```bash
helm install demo oci://ghcr.io/stefanprodan/charts/podinfo --version 6.17.0 \
  -n sarvaikam --create-namespace --set ui.message="hello"
helm list -n sarvaikam
helm upgrade demo oci://ghcr.io/stefanprodan/charts/podinfo --version 6.17.0 \
  -n sarvaikam --reuse-values --set replicaCount=2
helm get values demo -n sarvaikam
helm history demo -n sarvaikam
helm rollback demo 1 -n sarvaikam
```

Three traps catch most people:

- **Pass `-n` on every command.** Releases belong to a namespace. Without `-n`, Helm looks in your current
  context's namespace, so `helm list` shows nothing, `helm upgrade` can't find the release, and `helm upgrade --install` creates a
  second copy in the wrong namespace.
- **An upgrade starts from the chart's defaults** unless you say otherwise. Without `--reuse-values` (or the same
  `--set` flags and values files again), the upgrade above would quietly drop `ui.message`. `helm get values`
  shows what the release really uses. `--reuse-values` also ignores new defaults from a newer chart version;
  `--reset-then-reuse-values` applies those first. In practice, keep your values in a file in Git and pass
  `-f values.yaml` every time. Then the file, not your shell history, is the truth.
- **Pin `--version`.** Without it you get the newest chart, which may change behaviour under you.

Helm 4 changed some flags. `--atomic` is now `--rollback-on-failure`, and `--wait` takes a strategy
(`--wait` alone means `watcher`). New installs use server-side apply by default.

## Inside a chart
`helm create content-service` scaffolds a working chart:

```text
content-service/
  Chart.yaml        # name, version (of the chart), appVersion (of the app)
  values.yaml       # default values
  templates/        # deployment.yaml, service.yaml, ingress.yaml, httproute.yaml, hpa.yaml, ...
    _helpers.tpl    # named templates for names and labels
    NOTES.txt       # printed after install
```

Templates are Go templates. `{{ .Values.replicaCount }}` reads a value, `.Release.Name` the release name, and
`.Chart.AppVersion` the chart's app version. `{{ include "content-service.labels" . | nindent 4 }}` inserts a
named template from `_helpers.tpl`, indented by four spaces. YAML is whitespace-sensitive, so getting `nindent`
wrong is the most common template bug. `{{-` trims the whitespace before a tag.

Chart `version` and `appVersion` are different. Bump `version` whenever the chart changes. `appVersion` is the
default image tag in the scaffold, so set `image.tag` explicitly or you deploy whatever `appVersion` says.

## Worked example
Create a chart, override two values, lint it, and render the Deployment without a cluster:

```bash
helm create content-service
cat > values-dev.yaml <<'YAML'
replicaCount: 2
image:
  repository: registry.example.com/sarvaikam/content-service
  tag: "3f9c2e1"
YAML
helm lint content-service -f values-dev.yaml
helm template content-service content-service -f values-dev.yaml \
  --show-only templates/deployment.yaml
```

Expected output:

```text
Creating content-service
==> Linting content-service
[INFO] Chart.yaml: icon is recommended

1 chart(s) linted, 0 chart(s) failed
---
# Source: content-service/templates/deployment.yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: content-service
  labels:
    helm.sh/chart: content-service-0.1.0
    app.kubernetes.io/name: content-service
    app.kubernetes.io/instance: content-service
    app.kubernetes.io/version: "1.16.0"
    app.kubernetes.io/managed-by: Helm
spec:
  replicas: 2
  selector:
    matchLabels:
      app.kubernetes.io/name: content-service
      app.kubernetes.io/instance: content-service
  template:
    metadata:
      labels:
        helm.sh/chart: content-service-0.1.0
        app.kubernetes.io/name: content-service
        app.kubernetes.io/instance: content-service
        app.kubernetes.io/version: "1.16.0"
        app.kubernetes.io/managed-by: Helm
    spec:
      serviceAccountName: content-service
      containers:
        - name: content-service
          image: "registry.example.com/sarvaikam/content-service:3f9c2e1"
          imagePullPolicy: IfNotPresent
          ports:
            - name: http
              containerPort: 80
              protocol: TCP
          livenessProbe:
            httpGet:
              path: /
              port: http
          readinessProbe:
            httpGet:
              path: /
              port: http
```

Read the render critically, as you would before a real deploy:

- The `version` label still says `1.16.0`, the scaffold's `appVersion`. Set `appVersion` in `Chart.yaml`.
- `containerPort` is `80` because the scaffold reuses `service.port`. `content-service` listens on 8081, so add
  a separate `containerPort` value, and real probe paths such as `/api/content/actuator/health/readiness`.
- The release name is `content-service`, so the objects are too. Release `content` would produce
  `content-content-service`: the helper adds the chart name unless the release name already contains it.

## Practice and self-review
- Fix the port and probes as described, then run `helm lint` and `helm template` again.
- Run `helm template` with `--set autoscaling.enabled=true`. Why does `replicas:` disappear from the Deployment?
- After an upgrade without `--reuse-values` or `-f`, which values does the release use? How do you check?
- Give two differences between `helm template` and `helm install`.
- Bump `image.tag` only. Which field in `Chart.yaml`, if any, must change?

## References
- [Helm documentation](https://helm.sh/docs/)
- [Charts](https://helm.sh/docs/topics/charts/)
- [Chart template guide](https://helm.sh/docs/chart_template_guide/)
- [helm upgrade](https://helm.sh/docs/helm/helm_upgrade/)
