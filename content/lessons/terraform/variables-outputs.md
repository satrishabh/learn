**Baseline:** Terraform CLI 1.17, `hashicorp/local` 2.9. **Prerequisites:** Your first configuration (blocks, `init`, `plan`, `apply`).

## What you will learn
You will replace hard-coded values with typed **input variables**, name repeated expressions with **locals**, and publish results with **outputs**. You will learn the order in which Terraform picks a variable's value, and how `count` and `for_each` create many similar resources from one block.

## Input variables: the parameters of a configuration
A `variable` block declares an input. Refer to it as `var.<name>`.

```hcl
variable "env" {
  description = "Environment name, used in every resource name."
  type        = string
  default     = "dev"
}
```

- **`type`** makes Terraform reject a wrong value before planning. Use `string`, `number` and `bool`, or collections such as `list(string)`, `map(number)` and `object({ name = string, port = number })`.
- **`default`** makes the variable optional. Without one, Terraform asks for a value interactively, or fails in CI with `No value for required variable`.
- **`description`** documents the input. It matters most once your folder becomes a module that others call.
- **`sensitive = true`** hides the value in plan and apply output. It does **not** keep it out of the state file, which stores it in plain text. Protect state accordingly (see the state lesson).

The advanced HCL lesson adds `validation` blocks that reject bad values with your own error message.

## Where values come from, and which one wins
You can set a variable in several places. When the same variable is set more than once, the later source in this list wins:

1. The `default` in the `variable` block.
2. Environment variables named `TF_VAR_<name>`, such as `TF_VAR_env=qa`.
3. The `terraform.tfvars` file, then `terraform.tfvars.json`.
4. Any `*.auto.tfvars` or `*.auto.tfvars.json` files, in alphabetical order.
5. `-var` and `-var-file` options on the command line, in the order you give them.

The trap: a `terraform.tfvars` file in the folder silently beats your `TF_VAR_` environment variable. Keep secrets out of committed `.tfvars` files. Pass them through `TF_VAR_` variables from your CI secret store.

## Locals and outputs
A **local value** names an expression so you write it once: `local.prefix` instead of repeating `"sarvaikam-${var.env}"` everywhere. Declare them in a `locals` block (plural) and refer to them as `local.<name>` (singular). Locals are computed inside the configuration; callers cannot set them. Use a variable when the caller should choose, and a local when the value is derived.

An **output** publishes a value after apply. Outputs print at the end of `terraform apply`, and `terraform output` shows them again. `terraform output -raw prefix` prints one value with no quotes, which suits scripts. Outputs are also how a module returns values to its caller, as the modules lesson shows.

If an output refers to a sensitive value, Terraform stops with `Output refers to sensitive values` until you add `sensitive = true` to the output too.

## Many similar resources: count and for_each
`count = 3` creates three instances, addressed by index: `aws_s3_bucket.logs[0]`, `[1]`, `[2]`. `for_each` takes a map or a set of strings and addresses instances by key: `local_file.service_env["content-service"]`. Inside the block, `each.key` and `each.value` give the current item.

Prefer `for_each` for anything with a name. With `count`, removing the first item of a list shifts every index down by one, so Terraform destroys and recreates the instances after it. With `for_each`, removing one key affects only that instance. Use `count` for "N identical copies", or `count = var.enabled ? 1 : 0` to make a resource optional.

## Worked example
Save as `main.tf`:

```hcl
terraform {
  required_providers {
    local = {
      source  = "hashicorp/local"
      version = "~> 2.9"
    }
  }
}

variable "env" {
  description = "Environment name, used in every file name."
  type        = string
  default     = "dev"
}

variable "services" {
  description = "Port for each service."
  type        = map(number)
  default = {
    content-service  = 8081
    progress-service = 8083
  }
}

locals {
  prefix = "sarvaikam-${var.env}"
}

resource "local_file" "service_env" {
  for_each = var.services

  filename = "${path.module}/out/${local.prefix}-${each.key}.env"
  content  = "SERVICE=${each.key}\nPORT=${each.value}\n"
}

output "prefix" {
  value = local.prefix
}

output "content_service_file" {
  value = local_file.service_env["content-service"].filename
}
```

Next to it, create `terraform.tfvars` containing one line, `env = "staging"`. Then set the same variable through the environment as well, and apply:

```bash
terraform init
export TF_VAR_env=qa
terraform apply -auto-approve
terraform state list
```

Expected output, from the end of the apply onwards:

```text
local_file.service_env["content-service"]: Creating...
local_file.service_env["progress-service"]: Creating...
local_file.service_env["progress-service"]: Creation complete after 0s [id=7aa5aa1f3f88569c844f92d61160403425e6b647]
local_file.service_env["content-service"]: Creation complete after 0s [id=5b07cc8a258d38dd9760a6e854c60f07ef819033]

Apply complete! Resources: 2 added, 0 changed, 0 destroyed.

Outputs:

content_service_file = "./out/sarvaikam-staging-content-service.env"
prefix = "sarvaikam-staging"
local_file.service_env["content-service"]
local_file.service_env["progress-service"]
```

The prefix is `staging`, not `qa`: `terraform.tfvars` beats `TF_VAR_env`. Both instances come from one block and are addressed by their map keys. Now run `terraform plan -var env=prod`. The command-line value wins, and because the file name changes, the plan says each file `must be replaced`.

## Practice and self-review
1. Add `auth-service = 8082` to the `services` default and plan. How many resources change, and why are the other two untouched?
2. Rewrite the resource with `count` over a list of service names. Then remove the first name and plan. What happens to the other instance?
3. Add a variable `db_password` with `sensitive = true` and an output that returns it. Read the error, then fix it.
4. Delete `terraform.tfvars` and apply again with `TF_VAR_env=qa` still set. What is the prefix now?

## References
- [Input variables](https://developer.hashicorp.com/terraform/language/values/variables)
- [Output values](https://developer.hashicorp.com/terraform/language/values/outputs)
- [Local values](https://developer.hashicorp.com/terraform/language/values/locals)
- [The for_each meta-argument](https://developer.hashicorp.com/terraform/language/meta-arguments/for_each)
