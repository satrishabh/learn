**Baseline:** the AWS Well-Architected Framework (six pillars), AWS CLI v2, AWS Budgets and Cost Explorer. **Prerequisites:** the earlier AWS lessons, especially *Databases, monitoring and cost*, and the *Serverless* lesson.

## What you will learn
You will use the Well-Architected Framework to review a workload, such as the lessons API from the *Serverless* lesson. Then you will build the cost guardrails every account needs: tags you can report on, a budget with early warnings, and the main levers that lower the bill.

## Six pillars, and how to use them
| Pillar | The question it asks | Example for `content-service` |
|---|---|---|
| Operational excellence | Can we change and run it safely? | IaC, small reversible deploys, runbooks |
| Security | Who can do what, and would we notice abuse? | Least-privilege roles, encryption, CloudTrail |
| Reliability | Does it recover from failure? | Multi-AZ, tested restores, retries with backoff |
| Performance efficiency | Are we using the right resources? | Right instance family, caching, a CDN |
| Cost optimisation | Are we paying only for value? | Tags, budgets, right-sizing, commitments |
| Sustainability | Can we do the same work with less? | Higher utilisation, efficient hardware such as Graviton |

The pillars trade against each other. A standby database in a second AZ improves reliability and doubles that cost; the review makes you choose on purpose. The **AWS Well-Architected Tool** in the console asks each pillar's questions about a workload, records your answers, and lists high- and medium-risk issues as an improvement plan. **Lenses** add questions for a kind of workload, such as the Serverless Applications Lens. Repeat the review after big changes: it is a habit, not a certificate.

## See where the money goes
- **Tag** every resource with the same keys, such as `project`, `env` and `owner`, set from IaC so nobody forgets.
- Tags don't appear in billing until you **activate** them as cost allocation tags. New keys can take up to 24 hours to appear for activation, and up to 24 more to activate. Costs from before activation stay untagged.
- **Cost Explorer** groups spend by service, account or tag. **Cost Anomaly Detection** learns your normal spend and alerts on unusual jumps.
- **AWS Budgets** alerts on actual or forecasted spend. Budget data refreshes only a few times a day, so an alert can arrive after money is spent. A budget does not stop spending unless you add a **budget action**, such as applying a deny policy or stopping chosen EC2 or RDS instances.

## Levers that lower the bill
Work in this order, because each step changes what the next should buy:
1. **Delete waste:** idle load balancers, unattached EBS volumes, old snapshots, unused NAT Gateways, and log groups with no retention.
2. **Right-size:** AWS Compute Optimizer recommends instance types, Lambda memory sizes and more from real usage. Moving to Graviton (Arm) instances often improves price-performance.
3. **Match pricing to the workload:** use Spot for retryable batch work (an instance gets a two-minute interruption notice). Use S3 lifecycle rules or Intelligent-Tiering for data that cools.
4. **Commit last:** a **Savings Plan** trades a 1- or 3-year commitment, in dollars per hour, for lower rates. There are four types: Compute (EC2, Fargate and Lambda), EC2 Instance, Database and SageMaker AI. Commit only to the steady baseline you have after right-sizing.

Prices and discounts change, so check the official pricing pages rather than numbers in blog posts.

## Worked example
Save the budget as `budget.json`:

```json
{
  "BudgetName": "sarvaikam-monthly",
  "BudgetLimit": { "Amount": "50", "Unit": "USD" },
  "BudgetType": "COST",
  "TimeUnit": "MONTHLY"
}
```

Save two alerts as `notifications.json`: one when actual spend passes 80%, one when the forecast passes 100%.

```json
[
  {
    "Notification": { "NotificationType": "ACTUAL", "ComparisonOperator": "GREATER_THAN",
                      "Threshold": 80, "ThresholdType": "PERCENTAGE" },
    "Subscribers": [{ "SubscriptionType": "EMAIL", "Address": "<you@example.com>" }]
  },
  {
    "Notification": { "NotificationType": "FORECASTED", "ComparisonOperator": "GREATER_THAN",
                      "Threshold": 100, "ThresholdType": "PERCENTAGE" },
    "Subscribers": [{ "SubscriptionType": "EMAIL", "Address": "<you@example.com>" }]
  }
]
```

Then create the budget, activate a tag key, and report spend by that tag:

```bash
ACCOUNT_ID=$(aws sts get-caller-identity --query Account --output text)
aws budgets create-budget --account-id "$ACCOUNT_ID" \
  --budget file://budget.json --notifications-with-subscribers file://notifications.json
aws ce update-cost-allocation-tags-status \
  --cost-allocation-tags-status TagKey=project,Status=Active
aws ce get-cost-and-usage --time-period Start=2026-11-01,End=2026-12-01 \
  --granularity MONTHLY --metrics UnblendedCost --group-by Type=TAG,Key=project
```

`create-budget` prints nothing on success. A tag key can be activated only after it has appeared on your resources. In the cost report, groups have keys such as `project$content-service`; spend with no `project` tag falls under `project$`, which is your list of things to tag. The AWS Budgets pricing page says budgets without actions are free; prices change, so check it before adding actions. Delete the budget with `aws budgets delete-budget --account-id "$ACCOUNT_ID" --budget-name sarvaikam-monthly`.

## Practice and self-review
1. Review the *Serverless* lesson's API against the Reliability and Security pillars. Write down two risks and a fix for each.
2. Why should you right-size before you buy a Savings Plan?
3. A developer leaves a GPU instance running over a weekend. Which of today's tools would notice first, and which could stop it?
4. Add a third notification at 50% of actual spend. Do you need to recreate the budget?

## References
- [AWS Well-Architected Framework](https://docs.aws.amazon.com/wellarchitected/latest/framework/welcome.html)
- [Managing costs with AWS Budgets](https://docs.aws.amazon.com/cost-management/latest/userguide/budgets-managing-costs.html)
- [Savings Plans types](https://docs.aws.amazon.com/savingsplans/latest/userguide/plan-types.html)
- [AWS Budgets pricing](https://aws.amazon.com/aws-cost-management/aws-budgets/pricing/)
