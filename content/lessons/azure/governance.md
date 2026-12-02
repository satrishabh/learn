**Baseline:** Azure Policy, management groups and Azure landing zones as described in the Cloud Adoption Framework, Microsoft Cost Management, and the Azure CLI (`az policy`). **Prerequisites:** the *Resource hierarchy and Entra ID* lesson (scopes and RBAC), and the other Azure lessons.

## What you will learn
RBAC decides **who** may act. Governance decides **what** is allowed, even for people with Owner rights. You will write and assign Azure Policy rules, see how landing zones organise subscriptions, and set up the controls that keep the bill predictable.

## Azure Policy: rules on every request
A **policy definition** is a JSON rule: an `if` condition on resource fields, and a `then` **effect**. You **assign** it at a scope (management group, subscription or resource group), and it applies to everything below, like a role assignment. Group related definitions into an **initiative** (a policy set) and assign them together.

| Effect | What happens |
|---|---|
| `deny` | The create or update request fails |
| `audit` | The request succeeds; the resource is marked non-compliant |
| `modify` / `append` | Azure changes the request, for example adds a missing tag |
| `deployIfNotExists` | Deploys a related resource, such as a diagnostic setting |
| `disabled` | The rule is switched off |

Traps that catch people:
- Policy checks requests as they arrive. Existing resources are only **reported** as non-compliant; `deny` never deletes them. `modify` and `deployIfNotExists` fix existing resources only through a **remediation task**.
- `modify` and `deployIfNotExists` assignments need a **managed identity** with a role that can make the change.
- Assignments add up: the result is the most restrictive. A `deny` at the management group can't be loosened by an assignment lower down; use an **exemption** for a real exception.
- Roll out new rules with `--enforcement-mode DoNotEnforce` or the `audit` effect first. Read the compliance report, then switch to `deny`.
- Mode `Indexed` evaluates only resource types that support tags and location, so resource groups are skipped.

**Resource locks** (`CanNotDelete`, `ReadOnly`) are a separate guard: they stop deletes or changes even by an Owner, until someone removes the lock.

## Landing zones: governance at scale
An **Azure landing zone** is Microsoft's reference architecture for a multi-subscription estate. A **platform landing zone** holds shared services: identity, management (logging), connectivity (hub networking) and security. Each workload gets **workload landing zones**: subscriptions for its environments, placed under management groups such as Corp (internal), Online (internet-facing), Sandbox and Decommissioned.

The value is inheritance. Assign the security and tagging initiatives once on the top management groups, and every new subscription is governed the moment it is created, without a checklist. **Subscription vending** automates creating those subscriptions. Microsoft publishes accelerators (Bicep and Terraform) that deploy the hierarchy and its policies; start from one rather than a blank page. **Defender for Cloud** then scores your security posture across all of them.

## Cost control
- **Tags** make cost reports useful. Require them with policy, or inherit `env` and `owner` from the resource group with the built-in *Inherit a tag from the resource group if missing* policy.
- **Budgets** in Cost Management alert at thresholds of actual or forecast spend and can notify an action group. They do not stop resources by themselves.
- **Azure Advisor** lists idle and oversized resources. Turn on auto-shutdown for dev VMs.
- For steady workloads, **reservations** and the **Azure savings plan for compute** trade a 1- or 3-year commitment for lower prices; **Azure Hybrid Benefit** reuses existing Windows Server and SQL Server licences. Commit only after right-sizing. Prices change, so check the Azure pricing pages.

## Worked example
This custom rule reports or blocks resources whose `env` tag is missing or not `dev`, `test` or `prod`. Save the rule as `env-rule.json`:

```json
{
  "if": {
    "anyOf": [
      { "field": "tags['env']", "exists": "false" },
      { "field": "tags['env']", "notIn": "[parameters('allowedEnvs')]" }
    ]
  },
  "then": { "effect": "[parameters('effect')]" }
}
```

Save its parameters as `env-params.json`. The effect defaults to `Audit`, so the first rollout breaks nothing:

```json
{
  "allowedEnvs": { "type": "Array", "defaultValue": ["dev", "test", "prod"] },
  "effect": { "type": "String", "allowedValues": ["Audit", "Deny", "Disabled"], "defaultValue": "Audit" }
}
```

Create and assign it, plus two built-in policies:

```bash
SUB=/subscriptions/$(az account show --query id -o tsv)
az policy definition create --name env-tag-values --mode Indexed \
  --display-name "env tag must be dev, test or prod" \
  --rules env-rule.json --params env-params.json
az policy assignment create --name env-tag-values --policy env-tag-values --scope "$SUB"
# Built-in "Allowed locations"
az policy assignment create --name allowed-locations --scope "$SUB" \
  --policy e56962a6-4747-49cd-b67b-bf8b01975c4c \
  --params '{"listOfAllowedLocations": {"value": ["eastus", "westeurope"]}}'
# Built-in "Inherit a tag from the resource group if missing": modify needs an identity
az policy assignment create --name inherit-env --scope "$SUB" \
  --policy ea3f2387-9b95-492a-a190-fcdc54f7b070 --params '{"tagName": {"value": "env"}}' \
  --mi-system-assigned --identity-scope "$SUB" --role Contributor --location eastus
az policy remediation create --name inherit-env-fix --policy-assignment inherit-env
az policy state summarize --policy-assignment env-tag-values
```

The built-in *Allowed locations* policy's effect parameter defaults to `Deny`, so it blocks new resources elsewhere at once. A new assignment can take several minutes to apply. Existing resources are evaluated in a background scan, which `az policy state trigger-scan` starts on demand. Policy assignments are free. Remove them with `az policy assignment delete --name <name>`, then `az policy definition delete --name env-tag-values`.

## Practice and self-review
1. Switch `env-tag-values` to `Deny`. What happens to an existing VM without the tag, and to the next update of that VM?
2. Why does the inherit-tag assignment need `--mi-system-assigned` and a role, when the allowed-locations one does not?
3. A team needs one resource in `japaneast` for a year. Do you edit the policy, add an exemption, or move the subscription?
4. Sketch a management group hierarchy for `content-service` with dev and prod subscriptions and a sandbox.

## References
- [What is Azure Policy?](https://learn.microsoft.com/azure/governance/policy/overview)
- [Azure Policy effect basics](https://learn.microsoft.com/azure/governance/policy/concepts/effect-basics)
- [What is an Azure landing zone?](https://learn.microsoft.com/azure/cloud-adoption-framework/ready/landing-zone/)
- [Microsoft Cost Management budgets](https://learn.microsoft.com/azure/cost-management-billing/costs/tutorial-acm-create-budgets)
