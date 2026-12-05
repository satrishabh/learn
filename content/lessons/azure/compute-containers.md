**Baseline:** Azure as documented in December 2026; Azure CLI 2.x with the `containerapp` extension. **Prerequisites:** The *Resource hierarchy and Entra ID* and *VNets and network security* lessons, plus Docker and `kubectl` basics.

## What you will learn
How to choose between VMs, App Service, Functions, Container Apps and AKS, how they pull images, and how to run a container on Container Apps.

## The compute ladder
Each step down gives you more control and more work:

- **Functions** run code per event (see the *Azure Functions* lesson).
- **App Service** hosts web apps from code or a container. You pay for its plan even with no traffic.
- **Container Apps** runs containers on a managed platform with HTTP and event-based autoscaling. It can scale to zero and keeps each deployment as a **revision** you can split traffic between.
- **AKS** gives you the full Kubernetes API. Azure runs the control plane; you own node pools, upgrades and cluster add-ons.
- **Virtual Machines** and **VM Scale Sets** give you the OS to patch.

A sensible default for a new web service is Container Apps. Move to AKS when you need Kubernetes features, operators or custom networking.

## Images and pulling them safely
**Azure Container Registry** (ACR) stores images. Do not turn on the registry's admin user. Give the cluster or app a managed identity with the `AcrPull` role on the registry. For AKS, `az aks update -g <rg> -n <cluster> --attach-acr <registry-name>` sets that up. To use `kubectl` against an existing cluster:

```bash
az aks get-credentials -g <rg> -n <cluster>
kubectl get nodes
```

Each node should show `Ready`.

## Worked example
Deploy Microsoft's sample image to Container Apps:

```bash
az group create --name rg-lesson --location eastus
az provider register --namespace Microsoft.App
az provider register --namespace Microsoft.OperationalInsights
az containerapp up --name ca-hello --resource-group rg-lesson --location eastus \
  --environment env-lesson --image mcr.microsoft.com/k8se/quickstart:latest \
  --target-port 80 --ingress external \
  --query properties.configuration.ingress.fqdn
curl -s "https://<fqdn>" | head -n 5
az containerapp revision list -n ca-hello -g rg-lesson --query "[].name" -o tsv
```

The CLI may offer to install the `containerapp` extension. Creating the environment takes a few minutes. The `up` command prints an address such as `ca-hello.<id>.eastus.azurecontainerapps.io`. `curl` prints the first lines of the sample's HTML page, starting with `<html lang="en">`, and the revision list shows one revision.

The consumption plan has a monthly free grant; the Log Analytics workspace that `up` creates bills for ingested logs. Delete it all with `az group delete --name rg-lesson --yes`.

## Practice and self-review
1. Run `az containerapp update -n ca-hello -g rg-lesson --min-replicas 1`. What does it change for latency and cost?
2. Pick a service: a two-minute nightly script; a team that already ships Helm charts; a legacy Windows app.
3. Why is `AcrPull` through a managed identity safer than the registry admin password?

## References
- [Azure Container Apps overview](https://learn.microsoft.com/azure/container-apps/overview)
- [Azure Kubernetes Service](https://learn.microsoft.com/azure/aks/)
