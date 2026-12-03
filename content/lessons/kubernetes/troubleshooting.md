**Baseline:** Kubernetes 1.37 and `kubectl` 1.37; kubeconform 0.8. **Prerequisites:** Every earlier lesson in this topic, especially Pods, Deployments and ReplicaSets, Services and Ingress, and ConfigMaps, Secrets and probes.

## What you will learn
You will follow one systematic loop to find out why a workload is not serving traffic, read pod states and events instead of guessing, and recognise the handful of causes behind most failures. You will also learn what static validation can and cannot catch before you deploy.

## The loop: from symptom to cause
Work from the outside in, and let each step choose the next:

```bash
kubectl get pods -n sarvaikam -o wide                  # which state, which node, how many restarts?
kubectl describe pod <pod> -n sarvaikam                # Events at the bottom say what failed
kubectl logs <pod> -n sarvaikam --previous             # output of the container that crashed
kubectl events -n sarvaikam --types=Warning            # warnings across the namespace
kubectl get endpointslices -n sarvaikam -l kubernetes.io/service-name=content-service
```

- **`describe` first.** Its Events section usually names the problem in plain words: a failed pull, a missing Secret, a full node.
- **`logs --previous`** shows the last run of a restarted container. Plain `logs` shows the new run, which may have printed nothing yet.
- **Events expire**, by default after one hour. Investigate soon, or ship events to your logging system.
- **Add `-c <container>`** to `logs` when a pod has more than one container.

## Reading the symptom
| Symptom | Usual cause | Where to look |
|---|---|---|
| `Pending` | No node has enough CPU or memory for the requests, a taint with no toleration, or an unbound PVC | `describe pod` events such as `Insufficient memory`; `kubectl get pvc` |
| `ErrImagePull`, then `ImagePullBackOff` | Wrong image name or tag, a private registry without credentials | `describe pod`; check the tag exists; `imagePullSecrets` or node permissions |
| `CreateContainerConfigError` | A referenced ConfigMap, Secret or key does not exist | `describe pod` names the missing object |
| `CrashLoopBackOff` | The app starts and exits: bad config, an unreachable database, a wrong command | `logs --previous`; the exit code in `describe` |
| `OOMKilled`, exit code 137 | The container went over its memory limit and the kernel killed it | `describe pod` under Last State; raise the limit or fix the leak |
| `Running` but `0/1` ready | The readiness probe fails | `describe pod` probe events; test the probe path yourself |
| Ready, but the Service gives errors or times out | The Service selector matches no pods, or `targetPort` is wrong | EndpointSlices for the Service; compare labels and ports |

Exit code 137 is 128 + 9: the process received `SIGKILL`. Exit code 1 is usually your application reporting an error, so read its logs.

## Getting inside
When logs are not enough, test from inside the cluster, where Service DNS works:

- **A throwaway client pod:** `kubectl run tmp -n sarvaikam --rm -it --image=busybox:1.37 --restart=Never -- sh`, then `wget -qO- http://content-service:8081/api/content/actuator/health`. In a namespace that enforces the `restricted` Pod Security Standard, this plain pod is rejected; use a debug pod instead.
- **An ephemeral debug container:** `kubectl debug -it <pod> --image=busybox:1.37 --target=<container> --profile=restricted` adds a temporary container to a running pod, sharing its network and, with `--target`, its processes. It works even when the app image has no shell.
- **Port forwarding:** `kubectl port-forward svc/content-service 8081:8081` lets you call the Service from your laptop.

## Worked example
Static checks run before deployment. kubeconform validates manifests against the Kubernetes API schemas, with no cluster. This manifest contains three deliberate faults. Save as `broken.yaml`:

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: web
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
      containers:
        - name: web
          image: nginx:1.29-alpne # fault 1: a typo in the tag
          ports:
            - containerPort: 80
          env:
            - name: API_TOKEN
              valueFrom:
                secretKeyRef:
                  name: web-secrets # fault 2: this Secret does not exist
                  key: API_TOKEN
---
apiVersion: v1
kind: Service
metadata:
  name: web
spec:
  selector:
    app: website # fault 3: no pod has this label
  ports:
    - port: 80
      targetPort: 80
```

```bash
kubeconform -strict -summary broken.yaml
```

Expected output:

```text
Summary: 2 resources found in 1 file - Valid: 2, Invalid: 0, Errors: 0, Skipped: 0
```

Both objects are valid. The schema checks shape and types; it cannot know which tags exist in a registry, which Secrets exist in the cluster, or whether a selector matches anything. Those faults appear only at run time.

On a cluster (a local kind or minikube cluster is enough), apply the file and follow the loop. The faults surface one at a time:

1. `kubectl get pods` shows `ErrImagePull`, then `ImagePullBackOff`. `describe pod` reports that pulling `nginx:1.29-alpne` failed. Fix the tag and apply.
2. The image now pulls, and the pods show `CreateContainerConfigError`. `describe pod` says the Secret `web-secrets` was not found. Create it with `kubectl create secret generic web-secrets --from-literal=API_TOKEN=dev`. The kubelet retries on its own.
3. The pods are `Running` and ready, but `kubectl get endpointslices -l kubernetes.io/service-name=web` lists no endpoints, and a `wget` to `http://web` from a client pod fails. `kubectl get pods --show-labels` shows `app=web`, not `website`. Fix the selector, and the endpoints appear.

## Practice and self-review
1. Change `ports:` to `port:` in the container and run kubeconform with and without `-strict`. What does `-strict` add?
2. `describe pod` shows Last State `Terminated`, reason `OOMKilled`, exit code 137. Explain both values, and give two different fixes.
3. A pod has been `Pending` for ten minutes and its events say `Insufficient cpu`. Give two fixes, one in the manifest and one in the cluster.
4. A pod restarts every few minutes, and `kubectl logs` is empty. Which flag do you add, and why?
5. Write the order in which you would run the commands in "The loop" for a Service that returns errors, and say what each step rules out.

## References
- [Debug running pods](https://kubernetes.io/docs/tasks/debug/debug-application/debug-running-pod/)
- [Debug Services](https://kubernetes.io/docs/tasks/debug/debug-application/debug-service/)
- [Pod lifecycle](https://kubernetes.io/docs/concepts/workloads/pods/pod-lifecycle/)
- [kubeconform](https://github.com/yannh/kubeconform)
