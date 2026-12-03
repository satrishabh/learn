**Baseline:** Google Compute Engine managed instance groups with the current gcloud CLI, the `debian-13` image family; as documented in December 2026. **Prerequisites:** Images, cloud-init and Packer, and what a load balancer does.

## What you will learn
How groups of identical VMs scale and heal themselves, and when VMs still beat containers.

## Groups built from a template
You write an **instance template** (AWS: launch template) with the image, machine type and startup config. A group keeps a number of identical VMs running from it: AWS Auto Scaling groups, Azure Virtual Machine Scale Sets, Google managed instance groups (MIGs).

A group does three jobs:

- **Autoscaling:** adds VMs when a metric, usually average CPU, rises above a target, and removes them when it falls.
- **Autohealing:** with a health check, replaces VMs that stop answering.
- **Rolling updates:** replaces VMs a few at a time when you change the template.

Scaling in deletes VMs, so each VM must be stateless. Keep sessions and data elsewhere.

## Set targets for slow starts
A new VM must boot, run its startup steps and warm up. That often takes one to three minutes. At a 90% CPU target, users feel the overload long before help arrives. Around 60% leaves headroom, and a baked image shortens the wait. A cool-down period (Google now calls it the initialization period) stops the autoscaler from reading metrics of VMs that are still starting.

## When VMs are the right choice
Choose VMs for a custom kernel or kernel modules, legacy software tied to one OS, per-host licensing, GPUs with special drivers, or a hard isolation boundary between tenants. Otherwise containers are usually cheaper and faster to ship. They still run on VMs: Kubernetes nodes are VMs in a group like this.

## Worked example
Create a Google MIG that scales between two and six VMs. Save `startup.sh`:

```bash
#!/bin/bash
apt-get update && apt-get install -y nginx
```

Then run:

```bash
gcloud compute instance-templates create web-tmpl \
  --machine-type=e2-small --image-family=debian-13 --image-project=debian-cloud \
  --metadata-from-file=startup-script=startup.sh

gcloud compute instance-groups managed create web-mig \
  --zone=us-central1-a --template=web-tmpl --size=2

gcloud compute instance-groups managed set-autoscaling web-mig \
  --zone=us-central1-a --min-num-replicas=2 --max-num-replicas=6 \
  --target-cpu-utilization=0.6 --cool-down-period=90

gcloud compute instance-groups managed list-instances web-mig --zone=us-central1-a
```

You should see two instances named `web-mig-…` with status `RUNNING`. Delete one with `gcloud compute instances delete <instance-name> --zone=us-central1-a`, list again, and watch the group recreate it. Clean up with `gcloud compute instance-groups managed delete web-mig --zone=us-central1-a`.

## Practice and self-review
1. Why does a 90% CPU target hurt users during a traffic spike?
2. Your VMs keep shopping carts in local memory. What breaks when the group scales in?
3. Name two workloads on your team that should stay on VMs, and why.

## References
- [Managed instance groups](https://cloud.google.com/compute/docs/instance-groups)
- [Amazon EC2 Auto Scaling](https://docs.aws.amazon.com/autoscaling/ec2/userguide/)
