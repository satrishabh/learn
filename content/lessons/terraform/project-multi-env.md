**Baseline:** Terraform CLI 1.17 (S3 `use_lockfile` arrived in 1.10 and is generally available from 1.11), `hashicorp/local` 2.9. **Prerequisites:** Every earlier lesson in this topic, especially Remote state and backends, Modules and team workflows, and Testing Terraform and policy as code.

## What you will learn
You will design a repository that runs the same infrastructure in dev, staging and prod without copy-paste, and without any chance that a dev change touches prod. You will compare folders per environment with CLI workspaces, promote changes safely, and build a CI/CD pipeline around plans. Then you will build a small version that runs on your machine.

## One module, one root per environment
Put the shared design in modules, and give every environment a thin root module that calls them with its own sizes:

```text
infra/
  modules/
    network/      # VPC, subnets, NAT
    database/     # managed Postgres
    service/      # one application service
  envs/
    dev/main.tf       # small sizes, no deletion protection
    staging/main.tf
    prod/main.tf      # multi-AZ, deletion protection, more replicas
```

The rules that make this layout work:

- **Each environment has its own state**, in its own backend key or bucket. A bad apply in dev then cannot touch prod, because prod's state is not even loaded.
- **Differences live in the environment folders**, as module inputs. If prod needs a different shape, add an input with a safe default; do not fork the module.
- **Safe defaults point to production.** A module's `deletion_protection` defaults to `true`, and dev explicitly opts out. Forgetting a setting then errs on the safe side.
- **Share values between stacks through outputs.** The database stack can read the network stack's subnet IDs with the `terraform_remote_state` data source, but that needs read access to the whole state. Publishing values to a parameter store is often safer.

Each environment's backend uses partial configuration, so the same `backend "s3" { use_lockfile = true }` block works everywhere, and `terraform init -backend-config=prod.s3.tfbackend` supplies the bucket, key and region. Use a separate cloud account, subscription or project for prod where you can, so credentials for dev cannot reach it.

## Folders or workspaces?
`terraform workspace new staging` gives one configuration several named states in the same backend. It looks simpler, but it has two traps for environments. Every workspace shares one backend and one set of credentials, so the isolation is weak. And the active workspace is invisible in the code, so it is easy to apply to the wrong one. HashiCorp's own documentation says CLI workspaces are not suited to deployments that need separate credentials and access controls.

Use folders per environment for dev, staging and prod. Workspaces suit short-lived copies, such as one per feature branch for testing.

## Promotion and the pipeline
With local module paths, every environment uses the module code from the same commit, so a module change reaches all of them at once. Larger teams version modules as Git tags or in a private registry. Dev moves to `?ref=v1.5.0` first, and prod stays on `v1.4.0` until the new version has proved itself.

A pipeline that matches this layout:

1. **Pull request:** `fmt`, `validate`, `tflint`, security scanning, `terraform test`, then a `plan` for every changed environment, posted as a comment.
2. **Merge to main:** apply dev automatically.
3. **Manual approval:** apply staging, then prod, each from its own saved plan.
4. **Authenticate CI with OIDC** to the cloud, with a separate role per environment. Never store long-lived access keys in CI.

**Checklist:** remote state with locking, one state per environment, pinned provider and module versions, a committed lock file, tags on everything, and outputs for anything other stacks need.

## Worked example
A small version you can run: one `service` module and two environments, each with its own state. Save the module as `infra/modules/service/main.tf`:

```hcl
terraform {
  required_providers {
    local = {
      source  = "hashicorp/local"
      version = ">= 2.5"
    }
  }
}

variable "env" {
  type = string
}

variable "replicas" {
  type = number
}

variable "db_size" {
  type = string
}

variable "deletion_protection" {
  type    = bool
  default = true
}

resource "local_file" "settings" {
  filename = "${path.root}/out/content-service.env"
  content  = <<-EOT
    ENV=${var.env}
    REPLICAS=${var.replicas}
    DB_SIZE=${var.db_size}
    DELETION_PROTECTION=${var.deletion_protection}
  EOT
}

output "summary" {
  value = "${var.env}: replicas=${var.replicas}, db=${var.db_size}, protected=${var.deletion_protection}"
}
```

Save `infra/envs/dev/main.tf`:

```hcl
terraform {
  required_providers {
    local = {
      source  = "hashicorp/local"
      version = "~> 2.9"
    }
  }
}

module "content_service" {
  source = "../../modules/service"

  env                 = "dev"
  replicas            = 1
  db_size             = "small"
  deletion_protection = false
}

output "summary" {
  value = module.content_service.summary
}
```

Copy it to `infra/envs/prod/main.tf` and change the `module` block to this. Prod does not set `deletion_protection`, so it gets the safe default:

```hcl
module "content_service" {
  source = "../../modules/service"

  env      = "prod"
  replicas = 3
  db_size  = "large"
}
```

From the `infra` folder, `-chdir` runs Terraform in each environment's folder in turn:

```bash
terraform -chdir=envs/dev init
terraform -chdir=envs/dev apply -auto-approve
terraform -chdir=envs/prod init
terraform -chdir=envs/prod apply -auto-approve
```

Expected output of the two applies, from each `Creating...` line:

```text
module.content_service.local_file.settings: Creating...
module.content_service.local_file.settings: Creation complete after 0s [id=06085045462964035981629c8733696c42673589]

Apply complete! Resources: 1 added, 0 changed, 0 destroyed.

Outputs:

summary = "dev: replicas=1, db=small, protected=false"
module.content_service.local_file.settings: Creating...
module.content_service.local_file.settings: Creation complete after 0s [id=1fe8cf18aceceb2bed8ec065f10faf9d3021fc3b]

Apply complete! Resources: 1 added, 0 changed, 0 destroyed.

Outputs:

summary = "prod: replicas=3, db=large, protected=true"
```

There are now two state files, `envs/dev/terraform.tfstate` and `envs/prod/terraform.tfstate`, and each knows only its own resource. Destroying dev cannot remove prod's file. In a real project, each folder would also hold a `backend "s3"` block and its own `.tfbackend` file.

## Practice and self-review
1. Add `envs/staging` with 2 replicas and a `medium` database. Which files did you have to touch, and which did you not?
2. Run `terraform -chdir=envs/dev destroy`. Check that the prod settings file and state are untouched.
3. Add a `validation` block so `replicas` must be at least 2 when `env` is `"prod"`, and a `terraform test` run that proves it.
4. Write the `prod.s3.tfbackend` file for this service, and explain why the bucket name cannot come from a variable.
5. A teammate proposes one folder with three CLI workspaces instead. Give two concrete risks.

## References
- [Backend configuration and partial configuration](https://developer.hashicorp.com/terraform/language/backend)
- [Workspaces](https://developer.hashicorp.com/terraform/language/state/workspaces)
- [The terraform_remote_state data source](https://developer.hashicorp.com/terraform/language/state/remote-state-data)
- [Configuring OpenID Connect in Amazon Web Services (GitHub Actions)](https://docs.github.com/en/actions/how-tos/secure-your-work/security-harden-deployments/oidc-in-aws)
