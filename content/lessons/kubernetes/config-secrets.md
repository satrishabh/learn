**Baseline:** Kubernetes 1.37 and `kubectl` 1.37, on a local `kind` cluster. **Prerequisites:** Pods, Deployments and ReplicaSets, and Services and Ingress.

## What you will learn
How to keep configuration and secrets out of images, and how probes decide whether a pod gets traffic or a restart.

## ConfigMaps and Secrets
Build one image; keep what changes between environments, such as URLs and passwords, outside it. A **ConfigMap** holds non-secret key-value pairs. A **Secret** has the same shape, for sensitive values.

Pods use them as environment variables (`envFrom` or `env`) or mounted files. Environment variables are read at container start, so after changing a ConfigMap, restart the pods: `kubectl rollout restart deployment/<name>`. Mounted files refresh after a short delay.

A Secret is **base64-encoded, not encrypted**. Anyone who can read the object can read the value. Restrict access with RBAC (see the advanced security lesson), enable encryption at rest for etcd, and never commit Secret YAML. In production, the External Secrets Operator syncs them from a cloud secret manager.

## Readiness, liveness and startup probes
The kubelet probes each container:

- **Readiness:** should this pod get traffic? On failure the pod is marked not ready in its Service's EndpointSlices and gets no traffic. It is not restarted.
- **Liveness:** is this container stuck? On failure the kubelet restarts it.
- **Startup:** holds off the other two until a slow-starting app is up. If it never succeeds, the kubelet kills the
  container and its restart policy applies.

By default a probe runs every 10 seconds, times out after 1 second, and acts after 3 failures in a row. Keep liveness simple. If it checks the database, a database outage restarts every pod. Put dependency checks in readiness.

## Worked example
```bash
kubectl create configmap app-config --from-literal=GREETING=hello
kubectl create secret generic app-secrets --from-literal=DB_PASSWORD=s3cret
kubectl get secret app-secrets -o jsonpath='{.data.DB_PASSWORD}' | base64 -d
```

The last command prints `s3cret`: base64 protects nothing. Save as `config-demo.yaml`:

```yaml
apiVersion: v1
kind: Pod
metadata:
  name: config-demo
spec:
  containers:
    - name: app
      image: nginx:1.27
      envFrom:
        - configMapRef: { name: app-config }
        - secretRef: { name: app-secrets }
      readinessProbe:
        httpGet: { path: /index.html, port: 80 }
        periodSeconds: 5
      livenessProbe:
        tcpSocket: { port: 80 }
```

```bash
kubectl apply -f config-demo.yaml
kubectl exec config-demo -- printenv GREETING
kubectl exec config-demo -- rm /usr/share/nginx/html/index.html
kubectl get pod config-demo -w
```

`printenv` prints `hello`. Once the page is gone, readiness gets 404s and within about 15 seconds `READY` shows `0/1`. `RESTARTS` stays 0: liveness only checks that port 80 accepts connections. Restore it with `kubectl exec config-demo -- sh -c 'echo ok > /usr/share/nginx/html/index.html'` and the pod is ready again.

## Practice and self-review
1. Make liveness an `httpGet` on `/index.html` and repeat. What happens to `RESTARTS`, and why does the page come back?
2. Change `GREETING` in the ConfigMap. Does `printenv` change without a restart?
3. Your service needs 90 seconds to warm a cache. Which probe protects it from liveness?

## References
- [Secrets](https://kubernetes.io/docs/concepts/configuration/secret/)
- [Liveness, readiness and startup probes](https://kubernetes.io/docs/concepts/configuration/liveness-readiness-startup-probes/)
