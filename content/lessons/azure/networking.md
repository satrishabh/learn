**Baseline:** Azure as documented in December 2026; Azure CLI 2.x. **Prerequisites:** The *Resource hierarchy and Entra ID* lesson, and CIDR notation.

## What you will learn
How to lay out a VNet, how NSG rules are evaluated, and how to reach platform services privately.

## Virtual networks and subnets
A **virtual network** (VNet) is a private network in one region. Unlike AWS, an Azure subnet is regional: it spans all availability zones in the region. Azure reserves five addresses per subnet, so a `/24` gives 251 usable addresses.

Do not rely on default outbound access, the implicit internet access Azure gives VMs. In VNets created with API versions released after 31 March 2026, and in the portal, subnets are private by default, so VMs there cannot reach the internet until you add an explicit method. Use a **NAT gateway** for outbound traffic.

## Network security groups
A **network security group** (NSG) attaches to a subnet, a network interface, or both. With both, traffic must pass both. Rules have a priority from 100 to 4096. Lower numbers are checked first, and the first match wins. NSGs are stateful, so replies to allowed traffic pass.

Default rules at priorities 65000 and above allow traffic within the VNet and from the Azure load balancer, allow outbound internet, and deny everything else in both directions. **Service tags** such as `Internet` stand in for IP ranges.

## Private endpoints and load balancing
A **private endpoint** gives one PaaS resource, such as a storage account, a private IP in your subnet. You also need a private DNS zone, such as `privatelink.blob.core.windows.net`, so the usual name resolves to that private IP. Then turn off public network access.

For load balancing: **Load Balancer** handles TCP and UDP in one region, **Application Gateway** handles HTTP in one region with an optional web application firewall, and **Front Door** is a global HTTP entry point.

## Worked example
```bash
az group create --name rg-lesson --location eastus
az network vnet create -g rg-lesson -n vnet-lesson --address-prefixes 10.1.0.0/16 \
  --subnet-name snet-app --subnet-prefixes 10.1.1.0/24
az network nsg create -g rg-lesson -n nsg-app
az network nsg rule create -g rg-lesson --nsg-name nsg-app -n allow-https \
  --priority 200 --direction Inbound --access Allow --protocol Tcp \
  --source-address-prefixes Internet --destination-port-ranges 443
az network vnet subnet update -g rg-lesson --vnet-name vnet-lesson -n snet-app \
  --network-security-group nsg-app
az network nsg rule list -g rg-lesson --nsg-name nsg-app --include-default -o table
```

The table shows `allow-https` at priority 200 and six default rules. VNets and NSGs are free. Clean up with `az group delete --name rg-lesson --yes`.

## Practice and self-review
1. Add a rule at priority 100 that denies 443 from one IP. Which wins, and why?
2. A VM still resolves a storage account with a private endpoint to a public IP. What is missing?
3. Pick a load balancer for a global web app, and for internal TCP traffic.

## References
- [Azure Virtual Network overview](https://learn.microsoft.com/azure/virtual-network/virtual-networks-overview)
- [Network security groups](https://learn.microsoft.com/azure/virtual-network/network-security-groups-overview)
