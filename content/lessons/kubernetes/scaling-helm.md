**Baseline:** Kubernetes 1.37 and `kubectl` 1.37, on a local `kind` cluster; metrics-server 0.9. **Prerequisites:** Pods, Deployments and ReplicaSets, Services and Ingress, and ConfigMaps, Secrets and probes. A local `kind` cluster.

## What you will learn
How the Horizontal Pod Autoscaler decides how many replicas to run, and where Helm, Kustomize and GitOps fit when you manage many manifests.

## How the Horizontal Pod Autoscaler decides
The **HorizontalPodAutoscaler** (HPA) changes a Deployment's replica count based on a metric. It needs **metrics-server** for CPU and memory. CPU utilization is measured against each pod's CPU **request**, so without requests there is no percentage.

About every 15 seconds it computes:

`desired = ceil(current replicas × current metric / target)`

With 4 replicas at 140% of their request and a 70% target, it asks for 8. Scaling down waits for a 5-minute stabilization window by default, so a short dip does not remove pods you need again.

The HPA changes the number of pods; it can't add nodes. If no node has room for new pods, they stay `Pending` until a node autoscaler, such as Cluster Autoscaler or Karpenter, adds nodes. Managed services (EKS, AKS, GKE) run the control plane and offer node autoscaling.

## Helm, Kustomize and GitOps
A real service needs many manifests across several environments. Three tools help; the Helm and GitOps topic teaches each:

- **Helm** packages templated manifests as a **chart** with a `values.yaml`, and keeps release history for `helm rollback`.
- **Kustomize** applies template-free overlays, built into `kubectl apply -k`.
- **Argo CD** and **Flux** (GitOps) keep the cluster matching a Git repository and correct drift.

## Worked example
Install metrics-server. On kind it needs `--kubelet-insecure-tls`, because kubelet certificates there are self-signed.

```bash
kubectl apply -f https://github.com/kubernetes-sigs/metrics-server/releases/latest/download/components.yaml
kubectl patch deployment metrics-server -n kube-system --type=json \
  -p '[{"op":"add","path":"/spec/template/spec/containers/0/args/-","value":"--kubelet-insecure-tls"}]'
kubectl create deployment web --image=nginx:1.27
kubectl set resources deployment web --requests=cpu=50m
kubectl expose deployment web --port=80
```

Save as `hpa.yaml` and apply it with `kubectl apply -f hpa.yaml`:

```yaml
apiVersion: autoscaling/v2
kind: HorizontalPodAutoscaler
metadata:
  name: web
spec:
  scaleTargetRef:
    apiVersion: apps/v1
    kind: Deployment
    name: web
  minReplicas: 2
  maxReplicas: 10
  metrics:
    - type: Resource
      resource:
        name: cpu
        target:
          type: Utilization
          averageUtilization: 70
```

Generate load, then watch:

```bash
kubectl run load --image=busybox:1.37 --restart=Never -- \
  sh -c 'while true; do wget -q -O- http://web > /dev/null; done'
kubectl get hpa web --watch
```

Within a minute or two, `TARGETS` climbs above 70% and `REPLICAS` rises. Run `kubectl delete pod load`. About five minutes later, replicas drop back to 2.

## Practice and self-review
1. Remove the CPU request and check `kubectl describe hpa web`. What error appears?
2. Calculate the desired replicas for 3 pods at 210% with a 70% target. Check it against the formula.
3. Your HPA wants 20 pods but 12 are `Pending`. What is missing?

## References
- [Horizontal Pod Autoscaling](https://kubernetes.io/docs/tasks/run-application/horizontal-pod-autoscale/)
- [Helm documentation](https://helm.sh/docs/)
