**Baseline:** Kubernetes 1.37 and `kubectl` 1.37, on a local `kind` cluster; Gateway API as documented in December 2026. **Prerequisites:** Pods, Deployments and ReplicaSets. A local cluster with the `web` Deployment from that lesson (label `app: web`, image `nginx:1.27`).

## What you will learn
How a Service gives a changing set of pods one stable address, which Service type to use, and how an Ingress routes outside HTTP traffic to Services.

## Why pods need a Service
Pods are replaced all the time: during a rollout, after a crash, when a node drains. Each replacement gets a new IP, and clients cannot track that.

A **Service** gives a stable virtual IP and DNS name: `web` in the same namespace, or `web.<namespace>.svc.cluster.local` anywhere in the cluster. It selects pods by label. Kubernetes keeps an **EndpointSlice** listing the matching pods, with a `ready` condition for each, and kube-proxy spreads connections across the ready ones. A pod failing its readiness probe stays in the list, marked not ready, and stops getting traffic. `port` is what clients call; `targetPort` is where the container listens.

## Service types
- **ClusterIP** (default): reachable only inside the cluster.
- **NodePort**: also opens a port, 30000 to 32767 by default, on every node.
- **LoadBalancer**: also asks the cloud for an external load balancer, which costs money.
- **Headless** (`clusterIP: None`): no virtual IP; DNS returns pod IPs. StatefulSets use this.

## Ingress routes HTTP by host and path
One load balancer per service gets expensive. An **Ingress** lets one entry point route by host and path, for example `api.example.com` to the `api` Service, and can terminate TLS.

An Ingress does nothing on its own. An **ingress controller** in the cluster, such as Traefik or a cloud provider's controller, reads it and configures a proxy. The Kubernetes project retired the community ingress-nginx controller in March 2026: it gets no more releases or security fixes, so check yours is maintained. For new work, look at the **Gateway API**, which is more expressive and splits duties between platform and app teams.

## Worked example
```bash
kubectl expose deployment web --port=80 --target-port=80
kubectl get service web
kubectl get endpointslices -l kubernetes.io/service-name=web
kubectl run tmp --rm -it --image=busybox:1.37 --restart=Never -- wget -qO- http://web
```

You should see type `ClusterIP`, an EndpointSlice with three pod IPs, and the nginx welcome page, found by the DNS name `web`. Then apply this `ingress.yaml` with `kubectl apply -f ingress.yaml`:

```yaml
apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: web
spec:
  rules:
    - host: web.example.local
      http:
        paths:
          - path: /
            pathType: Prefix
            backend:
              service:
                name: web
                port:
                  number: 80
```

`kubectl get ingress web` shows an empty `ADDRESS`: no controller is installed, so nothing acts on the rule.

## Practice and self-review
1. Scale `web` to 5 replicas and check the EndpointSlice again.
2. Change the Service selector to `app: wrong`. What do the endpoints and the `wget` call show?
3. When would you choose NodePort, LoadBalancer or an Ingress?

## References
- [Service](https://kubernetes.io/docs/concepts/services-networking/service/)
- [Ingress](https://kubernetes.io/docs/concepts/services-networking/ingress/)
- [Gateway API](https://gateway-api.sigs.k8s.io/)
