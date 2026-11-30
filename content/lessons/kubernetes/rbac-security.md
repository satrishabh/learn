## Access control

**RBAC** controls who can do what with the Kubernetes API:

```yaml
apiVersion: rbac.authorization.k8s.io/v1
kind: Role
metadata: { name: pod-reader, namespace: sarvaikam }
rules:
  - apiGroups: [""]
    resources: [pods, pods/log]
    verbs: [get, list, watch]
---
apiVersion: rbac.authorization.k8s.io/v1
kind: RoleBinding
metadata: { name: dev-read, namespace: sarvaikam }
subjects: [{ kind: Group, name: developers, apiGroup: rbac.authorization.k8s.io }]
roleRef: { kind: Role, name: pod-reader, apiGroup: rbac.authorization.k8s.io }
```

Check permissions with `kubectl auth can-i delete pods --as jane`.

## Network policies

**NetworkPolicy:** by default every pod can talk to every pod. Lock it down:

```yaml
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata: { name: db-only-from-backends }
spec:
  podSelector: { matchLabels: { app: postgres } }
  ingress:
    - from:
        - podSelector: { matchExpressions: [{ key: app, operator: In, values: [content-service, auth-service, progress-service] }] }
      ports: [{ port: 5432 }]
```

**Pod security:** label namespaces with `pod-security.kubernetes.io/enforce: restricted`, and set `runAsNonRoot`, `readOnlyRootFilesystem` and `allowPrivilegeEscalation: false` in `securityContext`.