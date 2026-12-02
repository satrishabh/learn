**Baseline:** Kubernetes 1.37 and `kubectl` 1.37, on a local `kind` cluster. **Prerequisites:** Kubernetes architecture (the API server, controllers and the reconcile loop), and Writing a Dockerfile.

## What you will learn
You will learn what a pod is and why you almost never create one directly. You will see how a Deployment manages ReplicaSets, which manage pods, and how labels tie the three together. Then you will roll out a new image version without downtime, and roll it back.

## Pods: the unit Kubernetes schedules
A **pod** is one or more containers that always run together on the same node. Containers in a pod share a network namespace, so they reach each other on `localhost` and share one IP address. They can also share volumes. Most pods hold one application container. Extra containers are for tightly coupled helpers, such as a log shipper.

Pods are disposable. A pod's IP changes when it is replaced, and a pod you create directly (a "bare" pod) is not recreated if its node fails. That is why you hand pods to a **controller** that recreates them, and give clients a Service instead of pod IPs (next lesson).

## ReplicaSets and Deployments
A **ReplicaSet** keeps a set number of identical pods running. Its controller counts the pods that match its **label selector**, and creates or deletes pods until the count matches `replicas`.

A **Deployment** sits on top and manages ReplicaSets for you. When you change the pod template, for example the image, it creates a **new** ReplicaSet and shifts pods from the old one to the new one step by step. The old ReplicaSet is scaled to zero but kept, so you can roll back. You work with Deployments; the ReplicaSets are an implementation detail you can still inspect.

The links are all labels:

- `spec.selector.matchLabels` says which pods the Deployment owns.
- `spec.template.metadata.labels` are the labels each new pod gets. They **must** match the selector, or the API server rejects the Deployment.
- The selector cannot be changed after creation. Choose stable labels, such as `app: web`, not ones that include a version.
- The Deployment adds a `pod-template-hash` label to each ReplicaSet and its pods, so ReplicaSets of different versions never claim each other's pods.

## Rolling updates and rollbacks
The default strategy, `RollingUpdate`, replaces pods gradually. Two settings control the pace:

- **`maxSurge`**: how many pods may exist **above** `replicas` during the update. The default is 25%, rounded up.
- **`maxUnavailable`**: how many may be **missing** below `replicas`. The default is 25%, rounded down.

For 3 replicas, the defaults work out to a surge of 1 and 0 unavailable: Kubernetes starts one new pod, waits until it is ready, removes one old pod, and repeats. The example below sets these values explicitly, so the intent is visible.

Traps to know:

- **A pod is "ready" as soon as its container starts**, unless you add a readiness probe (see the ConfigMaps, Secrets and probes lesson). Without one, a rollout can send traffic to an app that is still booting.
- **Never use the `latest` tag.** If the tag string in the template does not change, there is no new ReplicaSet and no rollout, and different nodes may run different images.
- **`kubectl rollout undo`** returns to the previous ReplicaSet's template. Kubernetes keeps 10 old ReplicaSets by default (`revisionHistoryLimit`).
- **Set resource requests.** The scheduler places pods by their CPU and memory requests. A memory **limit** stops one pod from taking the whole node.

## Worked example
This machine has no cluster, so this is a walkthrough with no recorded output. The manifest passes `kubeconform -strict` against the Kubernetes schemas. Save as `web.yaml`:

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: web
  labels:
    app: web
spec:
  replicas: 3
  selector:
    matchLabels:
      app: web
  strategy:
    type: RollingUpdate
    rollingUpdate:
      maxSurge: 1
      maxUnavailable: 0
  template:
    metadata:
      labels:
        app: web
    spec:
      containers:
        - name: web
          image: nginx:1.27
          ports:
            - containerPort: 80
          resources:
            requests:
              cpu: 50m
              memory: 64Mi
            limits:
              memory: 128Mi
```

Apply it and look at all three layers:

```bash
kubectl apply -f web.yaml
kubectl rollout status deployment/web
kubectl get deployment,replicaset,pods -l app=web --show-labels
kubectl delete pod -l app=web --wait=false
kubectl get pods -l app=web
```

What to look for:

- One Deployment, one ReplicaSet named `web-<hash>`, and three pods named `web-<hash>-<suffix>`, each with the `pod-template-hash` label.
- After the delete, new pods with new names appear at once. The ReplicaSet controller saw fewer pods than `replicas` and created replacements.

Now roll out a new version, then roll it back:

```bash
kubectl set image deployment/web web=nginx:1.29
kubectl rollout status deployment/web
kubectl get replicaset -l app=web
kubectl rollout history deployment/web
kubectl rollout undo deployment/web
```

During the update, `kubectl get pods -w` in another terminal shows a fourth pod appear before an old one terminates. Afterwards there are two ReplicaSets: the new one with 3 pods and the old one with 0. `rollout history` lists revisions 1 and 2, and `undo` scales the old ReplicaSet back up. In real projects, change the image in `web.yaml` and apply it, so Git stays the source of truth.

## Practice and self-review
1. Change the template label to `app: web2` but leave the selector as `app: web`, and apply. Read the error and explain it.
2. Set the image to `nginx:does-not-exist`. What happens to the old pods during the failed rollout, and why does `maxUnavailable: 0` matter here?
3. Create a bare pod with `kubectl run solo --image=nginx:1.27`, then delete it. Compare with deleting a Deployment's pod.
4. Calculate the surge and unavailable pods for 10 replicas with the default 25% settings.
5. Why is `app: web` a better selector label than `version: "1.27"`?

## References
- [Pods](https://kubernetes.io/docs/concepts/workloads/pods/)
- [Deployments](https://kubernetes.io/docs/concepts/workloads/controllers/deployment/)
- [ReplicaSet](https://kubernetes.io/docs/concepts/workloads/controllers/replicaset/)
- [kubectl rollout](https://kubernetes.io/docs/reference/kubectl/generated/kubectl_rollout/)
