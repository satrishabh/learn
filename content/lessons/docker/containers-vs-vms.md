**Baseline:** Docker Engine 29 on Linux with cgroup v2 (Docker Desktop behaves the same unless noted), `nginx:1.27`, `alpine`. **Prerequisites:** How virtualization works (from the Virtual Machines topic) and basic Linux processes. Docker installed.

## What you will learn
What a container really is, why it starts so much faster than a VM, and what you give up in exchange.

## A container is an isolated process
A VM runs a whole guest operating system on virtual hardware. A container does not. It is an ordinary Linux process that the kernel isolates in two ways:

- **Namespaces** change what the process can see. The PID namespace gives it its own process list, the network namespace its own interfaces and ports, and the mount namespace its own filesystem.
- **Cgroups** limit what it can use: CPU time, memory and the number of processes.

There is no guest kernel to boot, so a container starts in well under a second once its image is on disk. Images are often tens of megabytes, not the gigabytes of a VM disk.

An **image** is a read-only stack of filesystem layers plus metadata, such as the command to run. A **container** is a running instance of an image with a thin writable layer on top. Delete the container and that layer is gone, which is why lasting data goes in volumes (see the advanced lesson on networking and volumes).

## What you give up
Every container on a host shares one kernel. A kernel vulnerability can let a process escape to the host, which a VM boundary would usually contain. For untrusted code, teams use sandboxed runtimes such as gVisor or Kata Containers, or Firecracker microVMs.

Linux containers also need a Linux kernel. On macOS and Windows, Docker Desktop runs them inside a small Linux VM.

## Worked example
```bash
docker run --rm -d --name web -p 8080:80 nginx:1.27
curl -s --retry 10 --retry-delay 1 --retry-all-errors http://localhost:8080 | grep title
docker top web
docker stop web
```

`curl` retries while nginx starts, then prints `<title>Welcome to nginx!</title>`. `docker top` lists the nginx master and worker processes: real processes on the host. `--rm` deletes the container when it stops.

Now look at the isolation:

```bash
docker run --rm alpine ps
docker run --rm alpine uname -r
docker run --rm --memory 64m alpine cat /sys/fs/cgroup/memory.max
```

`ps` shows only itself, as PID 1: the PID namespace hides everything else. `uname -r` prints the same kernel version as `uname -r` on a Linux host (on Docker Desktop, the kernel of its VM). The last command prints `67108864`, the 64 MB limit, on hosts that use cgroup v2.

## Practice and self-review
1. Time `docker run --rm alpine true` with `time`. Compare it with how long a cloud VM takes to boot.
2. Run `docker run --rm --pid=host alpine ps` on a Linux host. What changed, and why is that flag risky?
3. Your platform runs code uploaded by customers. Are plain containers enough? What would you add?

## References
- [Docker get started](https://docs.docker.com/get-started/)
- [Linux namespaces manual](https://man7.org/linux/man-pages/man7/namespaces.7.html)
