**Baseline:** Kubernetes 1.37 and `kubectl` 1.37; a CNI plugin that enforces NetworkPolicy, such as Calico or Cilium. **Prerequisites:** Pods, Deployments and ReplicaSets, Services and Ingress, ConfigMaps, Secrets and probes, and Image security and production best practices (Docker topic).

## What you will learn
You will lock down a namespace in three layers: **RBAC** decides who may do what through the Kubernetes API, **NetworkPolicy** decides which pods may talk to which, and **Pod Security Admission** decides what a pod may do on its node. You will apply all three to the `sarvaikam` namespace and check them from the command line.

## RBAC: who can do what with the API
Every API request has a subject (a user, a group or a ServiceAccount), a verb (`get`, `list`, `create`, `delete`...) and a resource. RBAC allows requests through two kinds of object:

- A **Role** lists permissions inside one namespace. A **ClusterRole** lists them cluster-wide, or as a reusable set.
- A **RoleBinding** grants a Role (or a ClusterRole) to subjects in one namespace. A **ClusterRoleBinding** grants across the whole cluster.

```yaml
apiVersion: rbac.authorization.k8s.io/v1
kind: Role
metadata:
  name: pod-reader
  namespace: sarvaikam
rules:
  - apiGroups: [""]
    resources: ["pods", "pods/log"]
    verbs: ["get", "list", "watch"]
---
apiVersion: rbac.authorization.k8s.io/v1
kind: RoleBinding
metadata:
  name: dev-read
  namespace: sarvaikam
subjects:
  - kind: Group
    name: developers
    apiGroup: rbac.authorization.k8s.io
roleRef:
  kind: Role
  name: pod-reader
  apiGroup: rbac.authorization.k8s.io
```

RBAC is **additive only**: there are no deny rules, so anything not granted is refused. Grant the least you can. Be careful with `secrets` (`list` reveals every value), `pods/exec`, `create` on pods (a pod can mount any Secret in its namespace), and the `*` wildcard. Bind to groups, not individual users, so access follows team membership.

Workloads authenticate as a **ServiceAccount**. Give each app its own, and set `automountServiceAccountToken: false` when the app never calls the API, so a compromised pod holds no token.

## NetworkPolicy: which pods may talk
By default every pod can reach every other pod in the cluster. A NetworkPolicy selects pods and lists the traffic they accept. The rules that confuse people:

- **Policies only allow.** Once **any** policy selects a pod for `Ingress`, all ingress traffic not allowed by some policy is dropped. A policy with `podSelector: {}` and no rules is therefore a **default deny** for the namespace.
- **Egress is separate.** If you restrict egress, allow DNS (port 53 to CoreDNS) too, or every name lookup fails.
- **The CNI plugin enforces policies, not the API server.** With a plugin that ignores them, the objects are accepted and nothing is blocked. Test that blocking actually happens.

This policy admits only the three backend services to PostgreSQL:

```yaml
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: db-only-from-backends
  namespace: sarvaikam
spec:
  podSelector:
    matchLabels:
      app: postgres
  policyTypes: ["Ingress"]
  ingress:
    - from:
        - podSelector:
            matchExpressions:
              - key: app
                operator: In
                values: ["content-service", "auth-service", "progress-service"]
      ports:
        - port: 5432
```

## Pod Security Admission: what a pod may do on its node
Namespace labels apply one of three **Pod Security Standards**: `privileged` (no limits), `baseline` (blocks known privilege escalations, such as host namespaces and privileged containers) and `restricted` (hardened best practice). Each standard can be applied in three modes: `enforce` rejects pods, `warn` shows a warning to the client, and `audit` records the violation in the audit log.

Under `restricted`, a pod must set `runAsNonRoot: true` and a `RuntimeDefault` (or `Localhost`) seccomp profile, at pod or container level, and every container must set `allowPrivilegeEscalation: false` and drop `ALL` capabilities. `readOnlyRootFilesystem: true` is not required, but add it where the app allows. Enforcement applies when pods are created, so existing pods keep running. To preview the effect on a namespace first, run `kubectl label --dry-run=server --overwrite ns <name> pod-security.kubernetes.io/enforce=restricted`, which warns about current pods that would violate it.

## Worked example
This machine has no cluster, so this is a walkthrough with no recorded output. The manifests in this lesson pass `kubeconform -strict`. Save as `secure-web.yaml`, along with the Role and RoleBinding above:

```yaml
apiVersion: v1
kind: Namespace
metadata:
  name: sarvaikam
  labels:
    pod-security.kubernetes.io/enforce: restricted
    pod-security.kubernetes.io/warn: restricted
---
apiVersion: v1
kind: ServiceAccount
metadata:
  name: web
  namespace: sarvaikam
automountServiceAccountToken: false # this app never calls the Kubernetes API
---
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: default-deny-ingress
  namespace: sarvaikam
spec:
  podSelector: {} # every pod in the namespace
  policyTypes: ["Ingress"]
---
apiVersion: apps/v1
kind: Deployment
metadata:
  name: web
  namespace: sarvaikam
spec:
  replicas: 2
  selector:
    matchLabels:
      app: web
  template:
    metadata:
      labels:
        app: web
    spec:
      serviceAccountName: web
      securityContext:
        runAsNonRoot: true
        runAsUser: 101 # the image's nginx user
        seccompProfile:
          type: RuntimeDefault
      containers:
        - name: web
          image: nginxinc/nginx-unprivileged:1.29-alpine
          ports:
            - containerPort: 8080
          securityContext:
            allowPrivilegeEscalation: false
            readOnlyRootFilesystem: true
            capabilities:
              drop: ["ALL"]
          volumeMounts:
            - name: tmp
              mountPath: /tmp # nginx writes its PID and temp files here
      volumes:
        - name: tmp
          emptyDir: {}
```

```bash
kubectl apply -f secure-web.yaml
kubectl get pods -n sarvaikam
kubectl auth can-i list pods -n sarvaikam --as jane --as-group developers
kubectl auth can-i delete pods -n sarvaikam --as jane --as-group developers
kubectl auth can-i get secrets -n sarvaikam --as jane --as-group developers
kubectl run tmp -n sarvaikam --image=busybox:1.37 --restart=Never -- sleep 60
```

What to look for:

- Both `web` pods reach `Running`: the image listens on 8080 as user 101, so it needs no root and no capabilities.
- `can-i` answers `yes` for listing pods, and `no` for deleting pods and reading Secrets. `--as` and `--as-group` impersonate the user, which your own account must be allowed to do (cluster admins are).
- `kubectl run` is rejected: the plain busybox pod sets none of the fields `restricted` requires, and the error lists each one.

## Practice and self-review
1. Remove `seccompProfile` from the Deployment and apply it. What happens to the Deployment, and where do you see the reason?
2. Add a NetworkPolicy that lets only pods labelled `app: frontend` reach `web` on port 8080. With the default deny in place, what can reach `web` without it?
3. Write a Role that lets the `progress-service` ServiceAccount read ConfigMaps in `sarvaikam`, and bind it.
4. Why is `create` on pods almost as powerful as `get` on Secrets?
5. Add an egress default deny to the namespace. Which extra rule do the apps need first?

## References
- [Using RBAC authorization](https://kubernetes.io/docs/reference/access-authn-authz/rbac/)
- [Network policies](https://kubernetes.io/docs/concepts/services-networking/network-policies/)
- [Pod Security Standards](https://kubernetes.io/docs/concepts/security/pod-security-standards/)
- [Pod Security Admission](https://kubernetes.io/docs/concepts/security/pod-security-admission/)
