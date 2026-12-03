**Baseline:** Azure as documented in December 2026; Azure CLI 2.x. **Prerequisites:** A terminal, the Azure CLI installed, and an Azure subscription where you are Owner.

## What you will learn
How management groups, subscriptions, resource groups and resources nest, how Microsoft Entra ID and Azure RBAC grant access, and why apps should use managed identities.

## Four levels of scope
Azure organizes everything as: **management groups** > **subscriptions** > **resource groups** > **resources**.

- A **subscription** is a billing and quota boundary. It trusts exactly one Entra tenant. Teams use separate subscriptions for production and development.
- A **resource group** holds related resources that share a lifecycle. Every resource belongs to exactly one group. The group has a location for its metadata, but its resources can be in other regions.
- Deleting a resource group deletes everything in it. That makes cleanup easy and mistakes expensive.

## Entra ID and Azure RBAC
**Microsoft Entra ID** (formerly Azure AD) is the identity service.

Access to resources uses **Azure RBAC**. A **role assignment** has three parts: a principal, a role and a scope. It applies to that scope and everything below it, and assignments add up. Common built-in roles:

- **Reader**: view everything, change nothing.
- **Contributor**: create and manage resources, but not grant access.
- **Owner**: everything, including role assignments.
- Data roles such as **Storage Blob Data Reader** control the data inside a service.

Entra roles, such as Global Administrator, manage the directory. They are separate from Azure RBAC roles, which manage resources.

## Managed identities instead of secrets
A **managed identity** is an Entra identity that Azure creates for a resource. Your code asks the platform for a token, so there is no secret to store or rotate. A **system-assigned** identity is deleted with its resource. A **user-assigned** identity is a standalone resource that several apps can share.

## Worked example
```bash
az login
az group create --name rg-lesson --location eastus
az identity create --resource-group rg-lesson --name id-lesson
PRINCIPAL_ID=$(az identity show -g rg-lesson -n id-lesson --query principalId -o tsv)
RG_ID=$(az group show -n rg-lesson --query id -o tsv)
az role assignment create --assignee-object-id "$PRINCIPAL_ID" \
  --assignee-principal-type ServicePrincipal --role Reader --scope "$RG_ID"
az role assignment list --scope "$RG_ID" --query "[].roleDefinitionName" -o tsv
```

You should see `Reader` in the list. Resource groups and managed identities are free. Keep `rg-lesson` for the next lessons, or delete it with `az group delete --name rg-lesson --yes`.

## Practice and self-review
1. The identity has Reader on `rg-lesson`. What changes if you assign it at the subscription instead?
2. Why should a CI pipeline get Contributor on one resource group rather than Owner on the subscription?
3. Explain the difference between a Global Administrator and a subscription Owner.

## References
- [Azure Resource Manager overview](https://learn.microsoft.com/azure/azure-resource-manager/management/overview)
- [What is Azure RBAC?](https://learn.microsoft.com/azure/role-based-access-control/overview)
- [Managed identities for Azure resources](https://learn.microsoft.com/entra/identity/managed-identities-azure-resources/overview)
