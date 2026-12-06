**Baseline:** Google Cloud as documented in December 2026; the current gcloud CLI. **Prerequisites:** The *Projects and IAM* lesson, and CIDR notation.

## What you will learn
How a global VPC works, how firewall rules pick targets, and how private VMs reach the internet and managed services.

## A global network with regional subnets
On Google Cloud, a **VPC network** is global. Its **subnets** are regional, and each spans every zone in its region. VMs in `us-central1` and `europe-west1` on the same network talk over internal IPs.

A network is **auto mode**, with a subnet in every region, or **custom mode**, where you create each subnet. New projects often get an auto-mode network called `default`. Use custom mode for real work. Google reserves four addresses in each subnet's primary range, so a `/24` gives 252 usable addresses.

## Firewall rules
VPC firewall rules belong to the network, not to a subnet. Each rule picks its **targets**: all instances, instances with a **network tag**, or instances running as a **service account**. Rules are stateful and have a priority from 0 to 65535; the lower number wins.

If no rule matches, the firewall falls back to an **implied action**: for VMs, deny ingress and allow egress. You cannot delete it, only override it with rules. The `default` network adds broad allow rules; review them.

Prefer service-account targets for sensitive rules. Anyone who can edit a VM can change its tags.

## Outbound access and private services
- **Cloud NAT**, configured on a Cloud Router, gives VMs without external IPs outbound access. Nothing can connect in through it. It is billed per hour and per GB.
- **Private Google Access**, set per subnet, lets those VMs reach Google APIs.
- **Private Service Access** reserves an IP range and peers it with Google's network, so Cloud SQL can have a private IP in your VPC.

## Worked example
```bash
gcloud services enable compute.googleapis.com
gcloud compute networks create lesson-vpc --subnet-mode=custom
gcloud compute networks subnets create lesson-subnet --network=lesson-vpc \
  --region=us-central1 --range=10.10.0.0/24 --enable-private-ip-google-access
gcloud compute firewall-rules create lesson-allow-iap-ssh --network=lesson-vpc \
  --direction=INGRESS --action=allow --rules=tcp:22 \
  --source-ranges=35.235.240.0/20 --target-tags=ssh
gcloud compute firewall-rules list --filter="network:lesson-vpc" \
  --format="table(name,direction,priority,sourceRanges.list())"
```

The list shows one rule at the default priority, 1000, allowing SSH only from Identity-Aware Proxy's range. The implied actions are not listed. Networks, subnets and firewall rules are free. Clean up in reverse order with `gcloud compute firewall-rules delete`, `gcloud compute networks subnets delete` and `gcloud compute networks delete`.

## Practice and self-review
1. Add a second subnet in `europe-west1` on the same network. What routing did you have to set up?
2. A VM with no external IP cannot run `apt-get update`. Which service fixes it, and which does not?

## References
- [VPC overview](https://cloud.google.com/vpc/docs/overview)
- [VPC firewall rules](https://cloud.google.com/firewall/docs/firewalls)
