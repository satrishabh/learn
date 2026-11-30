## Declare a deployment

```yaml
apiVersion: apps/v1
kind: Deployment
metadata: { name: web }
spec:
  replicas: 3
  selector: { matchLabels: { app: web } }
  template:
    metadata: { labels: { app: web } }
    spec:
      containers:
        - name: web
          image: nginx:1.27
          ports: [{ containerPort: 80 }]
```

## Apply it and watch it recover

```bash
kubectl apply -f web.yaml
kubectl rollout status deploy/web
kubectl delete pod -l app=web   # watch them come back
```