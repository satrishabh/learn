## Storage in Kubernetes

Pods are disposable, but databases are not. Kubernetes separates **what you need** from **how it is provided**.

- **StorageClass**: a type of disk (gp3 on AWS, managed-csi on Azure, pd-balanced on GCP)
- **PersistentVolumeClaim (PVC)**: a request, e.g. 10Gi ReadWriteOnce
- **PersistentVolume (PV)**: the actual disk, created dynamically by the CSI driver

```yaml
apiVersion: v1
kind: PersistentVolumeClaim
metadata: { name: data }
spec:
  accessModes: [ReadWriteOnce]
  storageClassName: standard
  resources: { requests: { storage: 10Gi } }
```

## StatefulSets

**StatefulSets** give each replica a stable name (`postgres-0`, `postgres-1`) and its own PVC through `volumeClaimTemplates`.

**Production advice:** run databases on managed services (RDS, Azure PostgreSQL, Cloud SQL) unless you have a strong reason not to, or use an operator such as CloudNativePG.