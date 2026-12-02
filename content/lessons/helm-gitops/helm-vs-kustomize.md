**Baseline:** Helm 4.3 and Kustomize 5.8 as built into `kubectl` 1.37. **Prerequisites:** the *Helm charts* lesson, and Kubernetes Deployments. The worked example needs `kubectl` but no cluster.

## What you will learn
You will see how Kustomize customises plain YAML with overlays instead of templates, compare it with Helm, and
decide which one to use for your own services and for third-party software.

## Kustomize: patches, not templates
Kustomize starts from ordinary, valid Kubernetes YAML, the **base**. Each environment gets an **overlay**: a
`kustomization.yaml` that points at the base and lists changes. Kustomize applies them and prints the result.

```text
deploy/
  base/                     # plain manifests + kustomization.yaml
  overlays/
    dev/kustomization.yaml  # 1 replica, the dev image
    prod/kustomization.yaml # 3 replicas, a pinned image, more memory
```

Common fields in a `kustomization.yaml`:

- `resources`: files or directories to include, such as `../../base`.
- `namespace`: sets the namespace on every object.
- `images`: changes an image's name or tag without touching the Deployment.
- `replicas`: changes the replica count of a named workload.
- `patches`: a strategic-merge or JSON 6902 patch for anything else.
- `configMapGenerator` and `secretGenerator`: build ConfigMaps from files and add a content hash to the name, so
  pods restart when the configuration changes.

Kustomize is built into `kubectl`: `kubectl kustomize <dir>` renders, and `kubectl apply -k <dir>` applies. The
copy inside `kubectl` can lag behind the standalone `kustomize` release.

Two traps. `commonLabels`, `patchesStrategicMerge` and `patchesJson6902` are deprecated; use `labels` and
`patches`. And `commonLabels` also changed every **selector**. A Deployment's selector can't be changed after
creation, so adding a label that way to a running app fails. `labels` leaves selectors alone unless you set
`includeSelectors: true`.

## Helm and Kustomize compared
| | Helm | Kustomize |
|---|---|---|
| Input | Go templates plus values | Plain YAML plus patches |
| Customisation | Only what the chart author exposed as values | Any field of any object |
| Packaging | Versioned charts in repositories and OCI registries | None; it's a directory in Git |
| Release tracking | Revisions, `helm history`, `helm rollback` | None; `kubectl` applies and forgets |
| Logic | Conditionals, loops, functions | None, on purpose |
| Where it runs | The `helm` CLI | Built into `kubectl` |

**Helm suits software you share or consume.** A chart lets the author hide 30 objects behind a handful of
values, with defaults, versioning and upgrades. That's why databases, ingress controllers and monitoring stacks
ship as charts. The cost is that templates are hard to read and review, and you can only change what the author
thought of.

**Kustomize suits your own services across environments.** The base is the real YAML, so a reviewer reads
what will be applied, and an overlay shows exactly what differs in production. The cost is no packaging, no
release history, and no built-in way to delete objects you removed from the directory.

**Many teams use both.** They install third-party charts with Helm, and keep their own services as Kustomize
bases and overlays. GitOps tools such as Argo CD, in the next lesson, render either one. When a chart is
missing a value you need, Kustomize can patch the chart's rendered output, through its `helmCharts` field (with
`--enable-helm`) or a Helm post-renderer.

## Worked example
Build a base for `content-service` and a production overlay, then render it:

```bash
mkdir -p base overlays/prod
cat > base/deployment.yaml <<'YAML'
apiVersion: apps/v1
kind: Deployment
metadata:
  name: content-service
spec:
  replicas: 1
  selector:
    matchLabels: { app: content-service }
  template:
    metadata:
      labels: { app: content-service }
    spec:
      containers:
        - name: content-service
          image: sarvaikam/content-service:dev
          resources:
            requests: { cpu: 100m, memory: 256Mi }
YAML
cat > base/kustomization.yaml <<'YAML'
resources: [deployment.yaml]
YAML
cat > overlays/prod/kustomization.yaml <<'YAML'
resources: [../../base]
namespace: sarvaikam
labels:
  - pairs: { env: prod }
replicas:
  - { name: content-service, count: 3 }
images:
  - name: sarvaikam/content-service
    newName: registry.example.com/sarvaikam/content-service
    newTag: 3f9c2e1
patches:
  - target: { kind: Deployment, name: content-service }
    patch: |-
      - op: replace
        path: /spec/template/spec/containers/0/resources/requests/memory
        value: 512Mi
YAML
kubectl kustomize overlays/prod
```

Expected output:

```text
apiVersion: apps/v1
kind: Deployment
metadata:
  labels:
    env: prod
  name: content-service
  namespace: sarvaikam
spec:
  replicas: 3
  selector:
    matchLabels:
      app: content-service
  template:
    metadata:
      labels:
        app: content-service
    spec:
      containers:
      - image: registry.example.com/sarvaikam/content-service:3f9c2e1
        name: content-service
        resources:
          requests:
            cpu: 100m
            memory: 512Mi
```

Each line of the overlay shows up in the output: the namespace, three replicas, the full image name with the
pinned tag, and the patched memory request. The `env: prod` label went on the Deployment only, not on the
selector or the pods. The base file never changed, so `kubectl kustomize base` still renders the dev version.

## Practice and self-review
- Add `overlays/dev` with 1 replica and the tag `dev-latest`. Render both overlays and compare them.
- Add `includeTemplates: true` under the `labels` entry. Where does `env: prod` appear now?
- Your team must install PostgreSQL and your own three services. Which tool would you use for each, and why?
- A chart has no value for the `tolerations` you need. Name two ways to add them without forking the chart.
- What can `helm rollback` do that Kustomize alone can't?

## References
- [Declarative management with Kustomize](https://kubernetes.io/docs/tasks/manage-kubernetes-objects/kustomization/)
- [The kustomization file reference](https://kubectl.docs.kubernetes.io/references/kustomize/kustomization/)
- [Helm charts](https://helm.sh/docs/topics/charts/)
