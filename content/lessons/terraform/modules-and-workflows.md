**Baseline:** Terraform CLI 1.17, `hashicorp/local` 2.9, `hashicorp/aws` 6.x, `terraform-aws-modules/vpc/aws` 6.x. **Prerequisites:** Variables, outputs and locals, and Remote state and backends.

## What you will learn
You will turn a folder of `.tf` files into a reusable **module**, call it many times with different inputs, and use published modules from the Terraform Registry safely. You will also learn the pull-request workflow that lets a team change shared infrastructure without surprises.

## Every folder is a module
A **module** is a folder of `.tf` files. The folder where you run `terraform` is the **root module**. A `module` block calls a **child module** and passes it inputs:

- The child's `variable` blocks are its parameters. Its `output` blocks are its return values, read by the caller as `module.<name>.<output>`.
- The child cannot see the caller's variables or resources. Everything it needs must be passed in. That makes it predictable and reusable.
- `terraform init` installs modules, as it does providers. Run it again after adding or changing a `module` block.

A good module wraps one idea with sensible defaults, such as "a service's settings" or "a network with public and private subnets". A module that only renames one resource adds a layer and no value.

Two rules keep modules reusable:

- **Configure providers in the root module only.** A child module lists `required_providers` with a minimum version, such as `>= 2.5`, and inherits the provider configuration. A module that contains its own `provider` block cannot be used with `for_each` or `count`.
- **Use `path.module` for files that ship with the module**, such as templates. `path.root` is the root module's folder.

## Module sources and versions
The `source` argument says where a module comes from:

| Source | Example | How to pin |
|---|---|---|
| Local path | `./modules/service-config` | Versioned with the same repository |
| Terraform Registry | `terraform-aws-modules/vpc/aws` | `version = "~> 6.9"` |
| Git | `git::https://github.com/org/modules.git//network?ref=v1.4.0` | The `ref` tag or commit |

The `version` argument works only for registry sources. Always pin published modules: an unpinned module can change under you on the next `init`. Read a public module's code before you use it, because it runs with your cloud credentials.

This call to the community VPC module validates with `terraform validate`; applying it needs an AWS account:

```hcl
provider "aws" {
  region = "eu-west-2"
}

module "vpc" {
  source  = "terraform-aws-modules/vpc/aws"
  version = "~> 6.9"

  name            = "sarvaikam-dev"
  cidr            = "10.0.0.0/16"
  azs             = ["eu-west-2a", "eu-west-2b"]
  private_subnets = ["10.0.1.0/24", "10.0.2.0/24"]
  public_subnets  = ["10.0.101.0/24", "10.0.102.0/24"]
}

output "private_subnet_ids" {
  value = module.vpc.private_subnets
}
```

## A team workflow
The goal is that nobody applies a change that nobody has reviewed:

1. **Branch and open a pull request.** CI runs `terraform fmt -check -recursive`, `terraform init` and `terraform validate`, then a linter such as `tflint`.
2. **CI runs `terraform plan`** against the real backend and posts the plan on the pull request. Reviewers read the plan, not only the code: a one-line change can mean "replace the database".
3. **After merge, apply from the main branch only**, in CI, ideally the saved plan that was reviewed. People do not apply from laptops.
4. **Commit `.terraform.lock.hcl`**, so CI and every laptop use the same provider builds.

Remote state with locking (the previous lesson) makes step 3 safe when two pipelines overlap. The testing lesson adds automated tests and policy checks to step 2.

## Worked example
This module writes one settings file per service. Save it as `modules/service-config/main.tf`:

```hcl
terraform {
  required_providers {
    local = {
      source  = "hashicorp/local"
      version = ">= 2.5"
    }
  }
}

variable "name" {
  description = "Service name, such as content-service."
  type        = string
}

variable "port" {
  description = "Port the service listens on."
  type        = number
}

variable "env" {
  description = "Environment name."
  type        = string
}

resource "local_file" "this" {
  filename = "${path.root}/out/${var.env}/${var.name}.env"
  content  = "SERVICE=${var.name}\nPORT=${var.port}\nENV=${var.env}\n"
}

output "file" {
  description = "Path of the generated settings file."
  value       = local_file.this.filename
}
```

Then the root module, `main.tf`, calls it once per service with `for_each`:

```hcl
terraform {
  required_providers {
    local = {
      source  = "hashicorp/local"
      version = "~> 2.9"
    }
  }
}

locals {
  services = {
    content-service  = 8081
    progress-service = 8083
  }
}

module "service" {
  source   = "./modules/service-config"
  for_each = local.services

  name = each.key
  port = each.value
  env  = "dev"
}

output "files" {
  value = module.service
}
```

```bash
terraform init
terraform apply -auto-approve
```

`init` prints `- service in modules\service-config` (with `/` on Linux and macOS). Expected output, from the first `Creating...` line:

```text
module.service["progress-service"].local_file.this: Creating...
module.service["content-service"].local_file.this: Creating...
module.service["content-service"].local_file.this: Creation complete after 0s [id=a1c69520e2c50a298caffed0a4198dc133f2c5a0]
module.service["progress-service"].local_file.this: Creation complete after 0s [id=c453cc22a7164ca65b0eece2b4a57b3359aae97c]

Apply complete! Resources: 2 added, 0 changed, 0 destroyed.

Outputs:

files = {
  "content-service" = {
    "file" = "./out/dev/content-service.env"
  }
  "progress-service" = {
    "file" = "./out/dev/progress-service.env"
  }
}
```

Resource addresses now include the module path, such as `module.service["content-service"].local_file.this`. The two creations run in parallel, so their order can differ on your machine. Notice that `init` found a local `>= 2.5` constraint and the root's `~> 2.9`, and chose one provider version that satisfies both.

## Practice and self-review
1. Add an `auth-service` on port 8082 to `local.services`. Which addresses appear in the plan?
2. Remove `env = "dev"` from the module call and run `terraform validate`. Read the error. What would you add to the module to make `env` optional?
3. Change the module's output to return the file's `content` too. How does the caller read it?
4. Your team's plan for a one-line change shows `-/+` on a database. What do you do before merging?

## References
- [Modules overview](https://developer.hashicorp.com/terraform/language/modules)
- [Module sources](https://developer.hashicorp.com/terraform/language/modules/sources)
- [Terraform Registry: AWS VPC module](https://registry.terraform.io/modules/terraform-aws-modules/vpc/aws/latest)
- [Running Terraform in automation](https://developer.hashicorp.com/terraform/tutorials/automation/automate-terraform)
