## Modules and a team workflow

A **module** is a folder of `.tf` files you call with inputs:

```hcl
module "vpc" {
  source  = "terraform-aws-modules/vpc/aws"
  version = "5.8.1"
  name    = "main"
  cidr    = "10.0.0.0/16"
}
```

## Production workflow

Production workflow:

1. `terraform fmt` and `terraform validate` in CI
2. Post `terraform plan` output on pull requests
3. Apply only from the main branch
4. Scan with `tflint` / `checkov`

The Terraform Registry publishes working AWS, Azure and GCP modules you can study.