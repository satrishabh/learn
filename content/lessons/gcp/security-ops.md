## Policies and identity

- **Organization policies** restrict, for example, external IPs or service-account key creation
- **Workload Identity Federation** lets GitHub Actions or AWS authenticate without keys
- **Secret Manager** stores secrets, and **Cloud KMS** manages encryption keys
- **VPC Service Controls** create data-exfiltration perimeters
- **Cloud Logging / Monitoring / Trace** give observability

```bash
gcloud iam workload-identity-pools create github --location=global
```

## Budgets and automation

Use budgets with Pub/Sub notifications to automatically act on cost overruns.