## Troubleshoot step by step

A systematic flow beats guessing.

```bash
kubectl get pods -n sarvaikam                # what state?
kubectl describe pod <pod> -n sarvaikam      # events at the bottom
kubectl logs <pod> -n sarvaikam --previous   # logs of the crashed container
kubectl get events -n sarvaikam --sort-by=.lastTimestamp
```

| Symptom | Usual cause | Fix |
|---|---|---|
| `ImagePullBackOff` | wrong image name/tag or missing registry auth | check image, imagePullSecrets, node IAM |
| `CrashLoopBackOff` | app exits on start (bad config, DB unreachable) | read `logs --previous` |
| `Pending` | no node has enough CPU/memory, or PVC unbound | `describe pod`, scale nodes, check StorageClass |
| `OOMKilled` | memory limit too low | raise limit or fix the leak |
| Running but 503 | readiness probe failing / Service selector mismatch | `kubectl get endpoints`, check labels |

## Debug from inside the cluster

**Debug from inside the cluster:**

```bash
kubectl run tmp --rm -it --image=busybox -- sh
wget -qO- http://content-service:8081/api/content/actuator/health
kubectl port-forward svc/content-service 8081:8081
```