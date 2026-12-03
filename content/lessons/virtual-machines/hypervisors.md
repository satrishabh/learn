**Baseline:** x86-64 Linux with systemd and the KVM kernel modules; hypervisor products as of December 2026. **Prerequisites:** Basic operating system ideas (processes, the kernel, memory) and a Linux command line.

## What you will learn
How a hypervisor runs several full operating systems on one physical machine, the difference between type 1 and type 2 hypervisors, and what that design costs you.

## What a hypervisor does
A **hypervisor** gives each virtual machine (VM) its own virtual CPUs, memory, disks and network cards.

Modern CPUs make this fast. Intel VT-x and AMD-V let guest code run directly on the processor. When the guest tries a privileged operation, such as changing page tables or talking to a device, the CPU traps to the hypervisor, which handles it and resumes the guest. Second-level address translation (Intel EPT, AMD NPT) maps guest memory to host memory in hardware. For devices, guests use paravirtualized drivers such as **virtio**, which are much faster than emulating a real network card.

To the host, each virtual CPU is usually just a thread. That is why a provider can sell a "2 vCPU" VM on a 96-core server.

## Type 1 and type 2
- **Type 1 (bare metal):** the hypervisor runs directly on the hardware. Examples: VMware ESXi, Microsoft Hyper-V, Xen, and KVM, a Linux kernel module that turns Linux itself into a hypervisor. AWS Nitro is based on KVM.
- **Type 2 (hosted):** the hypervisor is an application on a normal desktop OS. Examples: VirtualBox, VMware Workstation.

Clouds and data centres use type 1. Type 2 is for laptops and testing.

## What the design costs
Every VM boots its own kernel. That gives strong isolation, because a crash or kernel bug inside one guest stays inside it. The price is overhead: a VM usually takes tens of seconds to boot, and each guest OS holds hundreds of megabytes of memory before your application starts. Containers, covered in the Docker topic, share one kernel and avoid that cost, with weaker isolation.

## Worked example
On a Linux machine, check whether the CPU supports virtualization and whether you are already inside a VM.

```bash
grep -E -c '(vmx|svm)' /proc/cpuinfo   # vmx = Intel, svm = AMD
lsmod | grep kvm
systemd-detect-virt
```

On a physical machine with virtualization enabled, the first command prints a number above 0 (one per logical CPU), `lsmod` shows `kvm` plus `kvm_intel` or `kvm_amd`, and `systemd-detect-virt` prints `none`. Inside a cloud VM, `systemd-detect-virt` names the hypervisor instead, for example `kvm`, `amazon` or `microsoft`.

## Practice and self-review
1. Run the commands on your laptop and on a cloud VM. Explain each difference.
2. Why does a guest kernel bug not crash other VMs on the same host?
3. A host has 64 cores and runs VMs with 128 vCPUs in total. What happens when every VM is busy at once?

## References
- [KVM project](https://www.linux-kvm.org/)
- [systemd-detect-virt manual](https://www.freedesktop.org/software/systemd/man/latest/systemd-detect-virt.html)
