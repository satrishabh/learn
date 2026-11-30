## Six pillars

The **AWS Well-Architected Framework** has six pillars:

1. **Operational excellence**: IaC, runbooks, small reversible changes
2. **Security**: least-privilege IAM, encryption everywhere, GuardDuty, Security Hub
3. **Reliability**: multi-AZ, backups, health checks, tested restores
4. **Performance efficiency**: right instance families (Graviton), caching, CDNs
5. **Cost optimization**: right-sizing, Savings Plans, Spot for batch, S3 lifecycle rules
6. **Sustainability**: use managed services and efficient hardware

## Cost guardrails

**Cost guardrails to set on day one:**

```bash
aws budgets create-budget --account-id 123456789012 \
  --budget 'BudgetName=monthly,BudgetLimit={Amount=50,Unit=USD},TimeUnit=MONTHLY,BudgetType=COST'
```

Tag every resource (`project`, `env`, `owner`) and enable cost allocation tags. NAT Gateways and idle load balancers are common surprise costs.