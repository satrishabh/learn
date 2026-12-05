**Baseline:** Kubernetes 1.37 and `kubectl` 1.37, on a local `kind` cluster (kind 0.33). **Prerequisites:** Containers vs VMs and Writing a Dockerfile (Docker topic), and basic YAML. Docker, `kubectl` and `kind` installed.

## What you will learn
What runs inside a Kubernetes cluster, what each part does, and how they turn the state you declare into running containers.

## The control plane
The control plane makes decisions for the whole cluster:

- **kube-apiserver** is the front door. `kubectl`, controllers and nodes all talk to it, and it is the only component that reads and writes etcd.
- **etcd** is a consistent key-value store that holds every object. It uses the Raft protocol, so production clusters run three or five members and survive losing one or two.
- **kube-scheduler** picks a node for each new pod, based on its CPU and memory requests, affinity rules and taints.
- **kube-controller-manager** runs control loops: the Deployment, ReplicaSet, Node and Job controllers, among others.

On EKS, AKS or GKE, the provider runs the control plane for you.

## Worker nodes
Each node runs:

- **kubelet**, which watches for pods assigned to its node, asks the container runtime to start them and reports their status;
- a **container runtime**, such as containerd or CRI-O, reached through the Container Runtime Interface (CRI). Images built with Docker run unchanged;
- **kube-proxy**, which programs packet rules so Service addresses reach the right pods;
- a **CNI plugin**, which gives every pod its own IP address.

## Desired state and reconciliation
You do not tell Kubernetes to "start three containers". You store desired state, such as "three replicas of this pod", through the API server. Each controller loops: compare desired with actual, act on the difference, repeat. If a node dies, controllers create replacement pods elsewhere. Components do not call each other; they watch the API server and react.

## Worked example
```bash
kind create cluster --name demo
kubectl get nodes
kubectl get pods -n kube-system
```

`kind` runs the cluster inside a Docker container. You should see one `Ready` node, `demo-control-plane`. In `kube-system` you will find `etcd-demo-control-plane`, `kube-apiserver-demo-control-plane`, `kube-controller-manager-…`, `kube-scheduler-…`, `kube-proxy-…`, `coredns-…` and `kindnet-…` (kind's CNI plugin). On a managed cluster, the control-plane pods are not visible.

Now watch the chain of components react:

```bash
kubectl create deployment hello --image=nginx:1.27
kubectl events
```

Read the events in order: the deployment controller scales a ReplicaSet, the ReplicaSet controller creates a pod, `default-scheduler` reports `Scheduled`, and the kubelet reports `Pulling`, `Pulled`, `Created` and `Started`. `kubectl events` sorts by each event's latest time. The older `kubectl get events --sort-by=.lastTimestamp` would list `Scheduled` first: the scheduler records its events through the newer `events.k8s.io` API, which leaves `lastTimestamp` empty, and kubectl sorts empty values first. Clean up with `kind delete cluster --name demo`.

## Practice and self-review
1. Delete the `hello` pod with `kubectl delete pod -l app=hello`. Which controller brings it back?
2. If the scheduler stops, what happens to pods that are already running? To new ones?
3. Why must etcd be backed up, and why does a three-member etcd survive only one failure?

## References
- [Kubernetes components](https://kubernetes.io/docs/concepts/overview/components/)
- [kind](https://kind.sigs.k8s.io/)
