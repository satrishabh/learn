**Baseline:** cloud-init 26, Multipass 1.17 and Packer 1.16; AWS CLI v2 and the current gcloud CLI. **Prerequisites:** Launch and connect to a cloud VM, and basic YAML.

## What you will learn
Why you build VMs from code instead of configuring them by hand, and when to use cloud-init, Packer or Ansible.

## Why hand-built servers fail
If you SSH in and install packages by hand, nobody can rebuild that server exactly. Small fixes pile up and servers drift apart. When one dies, or you need ten more, you are guessing. Treat a VM as disposable instead: everything it needs is in code, so each new one is identical.

## Three tools, three jobs
- **cloud-init** runs on first boot. It reads a config, called user data, from the cloud's metadata service, then installs packages, writes files and runs commands. Most Linux cloud images, including Ubuntu, ship with it. Its output goes to `/var/log/cloud-init-output.log`.
- **Packer** bakes a **golden image**. It starts a temporary VM, runs your install steps, saves the disk as a reusable image and deletes the VM. You run `packer init .` and `packer build .` against a template.
- **Ansible** connects over SSH and configures servers that already exist. It needs no agent, so it suits long-lived fleets.

The main trade-off is boot time. Installing packages on every boot can take minutes and fails if a package mirror is down. A baked image boots ready to serve. A common pattern: bake the slow, stable parts with Packer, and use cloud-init only for per-instance settings. Terraform, covered in its own topic, then creates the VMs.

## Worked example
Save this as `cloud-init.yaml`:

```yaml
#cloud-config
package_update: true
packages:
  - nginx
write_files:
  - path: /var/www/html/index.html
    content: |
      <h1>built by cloud-init</h1>
runcmd:
  - systemctl enable --now nginx
```

The first line must be exactly `#cloud-config`, or cloud-init ignores the file. Test it locally with Multipass, which runs Ubuntu VMs on your laptop:

```bash
multipass launch --name web --cloud-init cloud-init.yaml
multipass exec web -- cloud-init status --wait
multipass exec web -- curl -s localhost
multipass delete --purge web
```

`cloud-init status --wait` blocks until first boot finishes, then prints `status: done`. While it waits it prints a dot every quarter of a second on the same line, so you may see `....status: done`. `curl` prints `<h1>built by cloud-init</h1>`. On `status: error`, read the output log inside the VM.

In the cloud, pass the same file as user data: `--user-data file://cloud-init.yaml` with `aws ec2 run-instances`, or `--metadata-from-file=user-data=cloud-init.yaml` with `gcloud compute instances create` on an Ubuntu image.

## Practice and self-review
1. Add a `users` entry to the file that creates a user with your SSH public key. Launch again and log in as that user.
2. Your VMs take four minutes to become healthy because cloud-init installs Java. What would you move into a Packer image?
3. When would you choose Ansible over a new image?

## References
- [cloud-init documentation](https://cloudinit.readthedocs.io/)
- [Packer documentation](https://developer.hashicorp.com/packer/docs)
