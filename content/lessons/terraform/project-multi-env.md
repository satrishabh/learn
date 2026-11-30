## Lay out the project

Put it all together with a layout that scales to many teams.

```text
infra/
  modules/
    network/      # VPC, subnets, NAT
    cluster/      # EKS / AKS / GKE
    database/     # managed Postgres
  envs/
    dev/main.tf       # calls modules with small sizes
    staging/main.tf
    prod/main.tf      # multi-AZ, deletion protection
```

Each environment has its **own state file**, so a bad apply in dev cannot touch prod.

```hcl
# envs/prod/main.tf
module "network" {
  source = "../../modules/network"
  cidr   = "10.0.0.0/16"
}

module "database" {
  source     = "../../modules/database"
  subnet_ids = module.network.private_subnet_ids
  multi_az   = true
}
```

## CI/CD pipeline

**CI/CD pipeline:**

1. PR opened: fmt, validate, tflint, checkov, `plan` for every changed env, plan posted as a PR comment
2. Merge to main: `apply` dev automatically
3. Manual approval: `apply` staging, then prod
4. Authenticate CI with **OIDC** to the cloud; never store long-lived keys

**Checklist:** remote state with locking, pinned provider and module versions, tags on everything, outputs for anything other stacks need.

Single-environment AWS, Azure and GCP setups follow this same design, and you can extend them.