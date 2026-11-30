## Govern and save

- **Azure Policy** enforces rules, e.g. allowed regions or required tags, and can auto-remediate
- **Landing zones** (Cloud Adoption Framework) give a standard hub-and-spoke network, identity and logging baseline
- **Defender for Cloud** gives a security posture score
- **Cost Management + Budgets** alerts on spend

```bash
az policy assignment create --name require-env-tag \
  --policy '/providers/Microsoft.Authorization/policyDefinitions/<id>' \
  --scope /subscriptions/<sub-id>
```

## Save on steady workloads

Use Reserved Instances or Savings Plans for steady workloads, and auto-shutdown for dev VMs.