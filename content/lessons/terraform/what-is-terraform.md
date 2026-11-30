## The idea

Infrastructure as Code (IaC) means describing servers, networks and databases in versioned files instead of clicking in a console.

## How Terraform works

**Terraform** reads `.tf` files written in HCL, compares them with the real world, and makes a plan to reconcile the two.

## Key ideas

- **Providers** talk to APIs (aws, azurerm, google, kubernetes...)
- **Resources** are the things you create
- **State** records what Terraform manages
- **Plan / Apply** previews changes, then executes them

## Try it

Install it from the HashiCorp website and check the version:

```bash
terraform -version
```

## Practice

**Practice:** Install Terraform and run `terraform -help`.