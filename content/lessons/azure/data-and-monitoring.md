**Baseline:** Azure as documented in December 2026; Azure CLI 2.x. **Prerequisites:** The *Resource hierarchy and Entra ID* and *VNets and network security* lessons.

## What you will learn
How to choose between PostgreSQL, Cosmos DB and Blob Storage, and how Azure Monitor, Log Analytics and Application Insights fit together.

## Data services
- **Azure Database for PostgreSQL flexible server** is managed PostgreSQL. Backups are kept 7 to 35 days with point-in-time restore. Zone-redundant high availability keeps a standby in another zone. Reach it privately through a VNet or private endpoint.
- **Cosmos DB** is a distributed NoSQL database with several APIs, including NoSQL and MongoDB. It offers five consistency levels, from strong to eventual; session is the default. You pay in request units (RUs), so the partition key decides both speed and cost.
- **Blob Storage** lives in a storage account. Access tiers (hot, cool, cold, archive) trade storage price against read price. Redundancy options include LRS (three copies in one data center) and ZRS (across zones).

## Azure Monitor, Log Analytics and Application Insights
Under **Azure Monitor**:

- **Platform metrics** arrive for most resources automatically.
- The **activity log** records control-plane operations, such as who created or deleted a resource, for 90 days.
- **Resource logs**, such as database query logs, are not stored until you add a **diagnostic setting** that sends them to a **Log Analytics workspace**. You query workspaces with KQL.
- **Application Insights** traces requests, dependencies and exceptions in your app.

Alerts fire on metrics or log queries and notify an **action group**.

## Worked example
Upload a blob with your Entra identity instead of an account key:

```bash
SA=<storage-account-name>
az group create --name rg-lesson --location eastus
az storage account create -g rg-lesson -n "$SA" -l eastus --sku Standard_LRS
az role assignment create --assignee "$(az ad signed-in-user show --query id -o tsv)" \
  --role "Storage Blob Data Contributor" \
  --scope "$(az storage account show -g rg-lesson -n "$SA" --query id -o tsv)"
az storage container create --account-name "$SA" -n notes --auth-mode login
echo "hello from blob" > hello.txt
az storage blob upload --account-name "$SA" -c notes -n hello.txt -f hello.txt --auth-mode login
az monitor activity-log list -g rg-lesson --offset 1h \
  --query "[].operationName.localizedValue" -o tsv
```

The name must be 3-24 lowercase letters and digits, globally unique. Owning the subscription does not let you read data, so you assign a data role. It can take a few minutes to apply, so retry on `AuthorizationPermissionMismatch`. The activity log then lists your create operations. Cost is a fraction of a cent. Clean up with `az group delete --name rg-lesson --yes`.

## Practice and self-review
1. Your PostgreSQL slow-query logs never appear in Log Analytics. What did you forget?
2. Orders are read mostly by customer. Why is `customerId` a better Cosmos DB partition key than `country`?

## References
- [Azure Database for PostgreSQL flexible server](https://learn.microsoft.com/azure/postgresql/flexible-server/overview)
- [Azure Monitor overview](https://learn.microsoft.com/azure/azure-monitor/overview)
