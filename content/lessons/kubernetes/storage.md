**Baseline:** Kubernetes 1.37 and `kubectl` 1.37, on a local `kind` cluster; `postgres:16-alpine`. **Prerequisites:** Pods, Deployments and ReplicaSets, Services and Ingress (headless Services), and ConfigMaps, Secrets and probes.

## What you will learn
You will learn how Kubernetes separates a request for storage from the disk that satisfies it, and which settings decide where a disk is created and what happens to it when you delete things. Then you will run PostgreSQL as a StatefulSet, and see why stable names and per-replica disks matter for stateful software.

## Volumes, PVs, PVCs and StorageClasses
A container's own filesystem is lost whenever the container restarts. A **volume** is declared in the pod spec and mounted into containers. An `emptyDir` volume survives container restarts but is deleted with the pod, which suits caches and scratch space. Data that must outlive a pod, such as a database, needs a persistent volume.
Kubernetes splits persistent storage into three objects, so application teams can ask for storage without knowing the cloud's disk API:

- A **PersistentVolumeClaim (PVC)** is the request: "10Gi, mountable read-write by one node". It lives in your namespace, and pods refer to it by name.
- A **PersistentVolume (PV)** is the actual disk, a cluster-wide object. You rarely create one by hand.
- A **StorageClass** describes a type of disk and who creates it: gp3 volumes through the AWS EBS CSI driver, `managed-csi` on AKS, `pd-balanced` on GKE. kind ships a default class, `standard`, that provisions folders on the node.

With **dynamic provisioning**, a new PVC makes the class's CSI driver create a disk and a matching PV, and binds the two. A PVC that names no class gets the cluster's default class.

```yaml
apiVersion: storage.k8s.io/v1
kind: StorageClass
metadata:
  name: fast-retain
provisioner: ebs.csi.aws.com
parameters:
  type: gp3
volumeBindingMode: WaitForFirstConsumer
reclaimPolicy: Retain
allowVolumeExpansion: true
---
apiVersion: v1
kind: PersistentVolumeClaim
metadata:
  name: uploads
spec:
  accessModes: ["ReadWriteOnce"]
  storageClassName: fast-retain
  resources:
    requests:
      storage: 10Gi
```

The settings that cause most surprises:

| Setting | Values | Why it matters |
|---|---|---|
| `accessModes` | `ReadWriteOnce` (one node), `ReadOnlyMany`, `ReadWriteMany`, `ReadWriteOncePod` (one pod) | Block disks such as EBS support only single-node modes. `ReadWriteMany` needs a shared file system, such as EFS, Azure Files or NFS. |
| `volumeBindingMode` | `Immediate` or `WaitForFirstConsumer` | Cloud disks are zonal. `Immediate` can create the disk in a zone where the pod cannot be scheduled, leaving it `Pending`. `WaitForFirstConsumer` waits until the pod is placed. |
| `reclaimPolicy` | `Delete` (the default for dynamic provisioning) or `Retain` | With `Delete`, deleting the PVC deletes the disk and its data. Use `Retain` for anything you cannot rebuild. |
| `allowVolumeExpansion` | `true` or `false` | If true, you can grow a PVC by raising its request. You can never shrink one. |

## StatefulSets: stable identity plus a disk each
A Deployment's pods are interchangeable: random names, and one shared PVC at most. Databases, queues and other clustered software need more, and a **StatefulSet** provides it:

- **Stable names.** Pods are `postgres-0`, `postgres-1` and so on, and a replacement keeps the same name.
- **Stable DNS.** Through a **headless Service** (`clusterIP: None`), each pod gets its own record: `postgres-0.postgres.<namespace>.svc.cluster.local`.
- **A disk per replica.** `volumeClaimTemplates` creates a PVC per pod, named `<template>-<pod>`, such as `data-postgres-0`. A rescheduled `postgres-0` reattaches to the same disk.
- **Ordered start-up.** By default, pod 1 starts only after pod 0 is ready, and scale-down removes the highest number first.

Two traps:

- **Replicas are not replication.** `replicas: 3` gives three separate, empty PostgreSQL servers. Copying data between them is the database's job, configured by you or an operator.
- **PVCs outlive the StatefulSet.** Deleting or scaling down a StatefulSet keeps its PVCs by default, which protects data but keeps costing money. `persistentVolumeClaimRetentionPolicy` changes this.

**Production advice:** run databases on a managed service (Amazon RDS, Azure Database for PostgreSQL, Cloud SQL) unless you have a strong reason not to. If you must run one in the cluster, use an operator such as CloudNativePG, which handles replication, failover and backups.

## Worked example
This machine has no cluster, so this is a walkthrough with no recorded output. Every manifest in this lesson passes `kubeconform -strict`. It follows this project's `deploy/k8s/postgres.yaml`. Save as `postgres.yaml`:

```yaml
apiVersion: v1
kind: Secret
metadata:
  name: postgres-auth
type: Opaque
stringData:
  POSTGRES_PASSWORD: devpass # for a local cluster only; never commit real secrets
---
apiVersion: v1
kind: Service
metadata:
  name: postgres
spec:
  clusterIP: None # headless: DNS returns each pod's own address
  selector:
    app: postgres
  ports:
    - port: 5432
---
apiVersion: apps/v1
kind: StatefulSet
metadata:
  name: postgres
spec:
  serviceName: postgres
  replicas: 1
  selector:
    matchLabels:
      app: postgres
  template:
    metadata:
      labels:
        app: postgres
    spec:
      containers:
        - name: postgres
          image: postgres:16-alpine
          ports:
            - containerPort: 5432
          env:
            - name: POSTGRES_PASSWORD
              valueFrom:
                secretKeyRef:
                  name: postgres-auth
                  key: POSTGRES_PASSWORD
            - name: PGDATA # a subfolder, because a fresh disk may hold lost+found
              value: /var/lib/postgresql/data/pgdata
          readinessProbe:
            exec:
              command: ["pg_isready", "-U", "postgres"]
            periodSeconds: 5
          volumeMounts:
            - name: data
              mountPath: /var/lib/postgresql/data
  volumeClaimTemplates:
    - metadata:
        name: data
      spec:
        accessModes: ["ReadWriteOnce"]
        resources:
          requests:
            storage: 1Gi
```

```bash
kubectl apply -f postgres.yaml
kubectl rollout status statefulset/postgres
kubectl get pvc,pv
kubectl exec postgres-0 -- psql -U postgres -c "create table notes(t text); insert into notes values ('kept');"
kubectl delete pod postgres-0
kubectl rollout status statefulset/postgres
kubectl exec postgres-0 -- psql -U postgres -c "select * from notes;"
```

What to look for:

- `kubectl get pvc` shows `data-postgres-0` as `Bound`, using kind's `standard` class, with a matching PV.
- After the delete, the controller recreates a pod with the **same** name, `postgres-0`, which mounts the same PVC. The `select` returns `kept`.
- Run `kubectl delete -f postgres.yaml`, then `kubectl get pvc`. The PVC is still there, and so is the data, until you delete the PVC yourself.

## Practice and self-review
1. Scale the StatefulSet to 3 and watch the pods start. In what order do they appear, and does `postgres-1` contain the `notes` table?
2. Change the volume to `emptyDir: {}` (and remove the template), insert the row, and delete the pod. What is left?
3. Your PVC on a cloud cluster stays `Pending` and its events mention a zone. Which StorageClass setting fixes it, and why?
4. Raise the PVC request from 1Gi to 2Gi. What must be true of its StorageClass? What happens if you try 512Mi?
5. Give two reasons to choose a managed database over this StatefulSet in production.

## References
- [Persistent Volumes](https://kubernetes.io/docs/concepts/storage/persistent-volumes/)
- [Storage Classes](https://kubernetes.io/docs/concepts/storage/storage-classes/)
- [StatefulSets](https://kubernetes.io/docs/concepts/workloads/controllers/statefulset/)
- [CloudNativePG](https://cloudnative-pg.io/)
