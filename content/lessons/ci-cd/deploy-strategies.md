## Deployment strategies

| Strategy | How | Trade-off |
|---|---|---|
| Rolling | replace pods gradually (Kubernetes default) | simple; mixed versions briefly |
| Blue/green | run new version alongside, switch traffic | instant rollback; double capacity |
| Canary | send 5% > 25% > 100% of traffic | catches issues early; needs metrics |
| Feature flags | deploy dark, enable per user | decouples deploy from release |

## Environments and rollback

Use GitHub **environments** with required reviewers for production, and keep deployments declarative: CI updates the image tag in Git and GitOps (next roadmap) applies it.

**Always** have an automated rollback path and run smoke tests after every deploy.