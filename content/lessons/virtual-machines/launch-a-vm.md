**Baseline:** Google Compute Engine with the current gcloud CLI, the `debian-13` image family; AWS CLI v2; as documented in December 2026. **Prerequisites:** How virtualization works, basic SSH, and a cloud account with the CLI installed and logged in.

## What you will learn
Which choices you make when you launch a cloud VM, how to reach it safely over SSH, and how to stop paying for it afterwards.

## The choices behind every launch
AWS EC2, Azure Virtual Machines and Google Compute Engine all ask the same questions:

- **Image:** the disk the VM boots from, for example Debian 13 or Ubuntu 24.04.
- **Machine type:** vCPUs and memory. A Google `e2-small` has 2 shared vCPUs and 2 GB of memory.
- **Region and zone:** where it runs, ideally close to your users.
- **Disk and firewall rules:** storage, and which ports are open.
- **Access:** how you log in. Use SSH keys, never passwords.

VMs are billed while they run, usually per second. A stopped VM costs nothing for compute, but you still pay for its disk until you delete it. On Azure, a VM shut down from inside the OS or with `az vm stop` is still billed; deallocate it (`az vm deallocate`) to stop compute charges.

## Access without exposing the VM
Bots find an open port 22 within minutes. Limit SSH to your own IP address at the very least. Google's auto-created `default` network, if your project has one, has a rule allowing SSH from anywhere, so check it. Better still, skip public SSH: Google IAP TCP forwarding, AWS Systems Manager Session Manager and Azure Bastion reach a VM without one.

## Worked example
Launch a small Debian VM on Google Cloud, allow SSH only from your address, and connect.

```bash
gcloud compute instances create web-1 \
  --zone=us-central1-a --machine-type=e2-small \
  --image-family=debian-13 --image-project=debian-cloud --tags=web

gcloud compute firewall-rules create ssh-from-me \
  --network=default --allow=tcp:22 \
  --source-ranges=<your-public-ip>/32 --target-tags=web

gcloud compute ssh web-1 --zone=us-central1-a
```

The first time, `gcloud compute ssh` creates a key pair in `~/.ssh/google_compute_engine` and installs the public key for you. Inside the VM:

```bash
grep PRETTY_NAME /etc/os-release
nproc
free -h
```

You should see `Debian GNU/Linux 13 (trixie)`, `2` CPUs and about 2 GB of total memory. Exit, then delete the VM so it stops billing:

```bash
gcloud compute instances delete web-1 --zone=us-central1-a
```

On AWS the equivalent launch is `aws ec2 run-instances --image-id <ami-id> --instance-type t3.micro --key-name <key-name> --security-group-ids <sg-id>`, and `aws ec2 terminate-instances --instance-ids <instance-id>` removes it.

## Practice and self-review
1. Launch, connect and delete the VM, then confirm with `gcloud compute instances list`.
2. Find the rule in the `default` network that opens port 22 to `0.0.0.0/0`. What would you change?
3. Explain the cost difference between a stopped VM and a deleted VM.
4. Connect with `gcloud compute ssh web-1 --zone=us-central1-a --tunnel-through-iap`, after allowing port 22 from IAP's range, `35.235.240.0/20`. Why can this work without an external IP?

## References
- [Compute Engine documentation](https://cloud.google.com/compute/docs)
- [Amazon EC2 documentation](https://docs.aws.amazon.com/ec2/)
