**Baseline:** Google Cloud as documented in December 2026; the current gcloud CLI. **Prerequisites:** The *Projects and IAM* and *Global VPC networking* lessons, plus Docker basics.

## What you will learn
How to choose between Compute Engine, Cloud Run and GKE, and how to deploy to Cloud Run.

## Compute Engine
**Compute Engine** gives you virtual machines. You pick the machine type, image and zone, and patch the OS. VMs are billed per second, with a one-minute minimum. **Spot VMs** cost much less but can be stopped at any time, so use them for batch work that can retry. A **managed instance group** creates identical VMs from a template, replaces unhealthy ones and scales on load.

## Cloud Run
**Cloud Run** runs a container image and gives it an HTTPS URL. Your container must listen on the port in the `PORT` environment variable, which defaults to 8080. Each deployment creates an immutable **revision**, and you can split traffic between revisions.

A new service created with gcloud or Terraform lets one instance handle up to 80 concurrent requests per vCPU, so 80 with the default single vCPU; one created in the console gets 80 whatever its CPU count. You can raise the limit to 1,000, or set 1 if your code cannot handle parallel requests. With the default of zero minimum instances, an idle service scales to zero and costs nothing, but the next request waits for a cold start. Set a minimum instance count when latency matters more than cost. **Cloud Run jobs** run containers to completion, for batch tasks.

## GKE
**GKE** gives you the Kubernetes API. It has two modes:

- **Autopilot**: Google manages the nodes, and you pay for the CPU and memory your pods request. Start here.
- **Standard**: you manage node pools, machine types and upgrades, and pay for the nodes.

Both add a cluster management fee. Pick GKE when you need Kubernetes itself: operators, Helm charts, many cooperating services, or portability. A single stateless web service is usually simpler on Cloud Run.

## Worked example
```bash
gcloud services enable run.googleapis.com
gcloud run deploy hello \
  --image=us-docker.pkg.dev/cloudrun/container/hello \
  --region=us-central1 \
  --allow-unauthenticated
URL=$(gcloud run services describe hello --region=us-central1 --format="value(status.url)")
curl -s "$URL" | head -n 5
gcloud run revisions list --service=hello --region=us-central1
```

The deploy command prints a `Service URL` ending in `run.app`. `curl` prints the first lines of the sample container's HTML page, starting with `<!doctype html>` (its title, "Congratulations | Cloud Run", comes just after), and the revisions list shows one revision serving all traffic. If your organization blocks public services, deploy without `--allow-unauthenticated` and send a token from `gcloud auth print-identity-token`.

A few requests fit within Cloud Run's free tier. Clean up with `gcloud run services delete hello --region=us-central1`.

## Practice and self-review
1. Redeploy with `--min-instances=1`. Time the first request after ten idle minutes, before and after.
2. Pick a service: a 3-hour video encode that can restart; a REST API with spiky traffic; a platform team running twenty services with Helm.
3. Your container listens on port 3000 and the deploy fails its health check. Give two fixes.

## References
- [Cloud Run documentation](https://cloud.google.com/run/docs)
- [Compute Engine documentation](https://cloud.google.com/compute/docs)
- [Cloud Run: maximum concurrent requests per instance](https://cloud.google.com/run/docs/about-concurrency)
