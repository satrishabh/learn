**Baseline:** Terraform CLI 1.17 (validation rules that refer to other variables need 1.9 or later), `hashicorp/archive` 2.8; the security group snippet uses `hashicorp/aws` 6.x. **Prerequisites:** Modules and team workflows, and Variables, outputs and locals (`for_each`, locals and outputs).

## What you will learn
Real modules need logic: reshape input data, repeat nested blocks, reject bad input before anything is built, and protect resources that must not be lost. You will learn the HCL features for each job, how to try expressions in `terraform console`, and the traps that make clever HCL hard to review.

## Expressions: shape the data first
HCL is not a programming language, but its expressions cover most needs. Keep the logic in `locals`, so resource blocks stay simple to read.

- **`for` expressions** build a list with `[for ... : ...]` or a map with `{ for ... : key => value }`. An `if` clause filters items.
- **Splat** `list[*].port` takes one attribute from every element.
- **Conditionals** `var.env == "prod" ? 3 : 1` choose a value. Both results must have the same type.
- **Functions** you will use often: `lookup(map, key, default)`, `try(expr, fallback)` for data that may be missing, `merge` for maps, and `alltrue` and `anytrue` for checks over a list.
- **`optional(type, default)`** inside an `object` type makes an attribute optional, so callers write only what differs.

`terraform console` evaluates expressions against the current folder's variables, without changing anything. With a `services` variable of type `map(object({ port = number, public = optional(bool, false) }))`, holding `content-service` on port 8081 (public) and `progress-service` on 8083, and a `sizes` map of `dev = "small"` and `prod = "large"`, a session looks like this:

```text
> [for name, s in var.services : name if s.public]
[
  "content-service",
]
> { for name, s in var.services : name => s.port }
{
  "content-service" = 8081
  "progress-service" = 8083
}
> values(var.services)[*].port
tolist([
  8081,
  8083,
])
> lookup(var.sizes, "staging", "medium")
"medium"
> try(var.services["auth-service"].port, 8080)
8080
```

A `for` over a map visits keys in lexical order, so the results are stable between runs.

## Dynamic blocks: repeat nested blocks
`for_each` repeats whole resources. Some resources take repeated **nested blocks** instead, such as the `ingress` rules of an AWS security group. A `dynamic` block generates them:

```hcl
resource "aws_security_group" "web" {
  name_prefix = "sarvaikam-web-"

  dynamic "ingress" {
    for_each = var.ingress_ports
    iterator = port
    content {
      description = "HTTP(S) on ${port.value}"
      from_port   = port.value
      to_port     = port.value
      protocol    = "tcp"
      cidr_blocks = ["0.0.0.0/0"]
    }
  }

  lifecycle {
    create_before_destroy = true
  }
}
```

Inside `content`, the iterator is named after the block (`ingress.key`, `ingress.value`) unless you rename it with `iterator`. To make a single block optional, loop over a list of zero or one item: `for_each = var.logging == null ? [] : [var.logging]`.

The traps: a `dynamic` block cannot generate meta-argument blocks such as `lifecycle`, and nested dynamic blocks quickly become unreadable. HashiCorp's advice is to use them sparingly, mainly to build a reusable module's interface. If the list never changes, write the blocks out.

## Fail early: validation and conditions
A wrong value should stop the plan with a clear message, not build the wrong thing.

- **`validation` blocks** in a `variable` check its value. Since Terraform 1.9 the condition can also refer to other variables, so "prod needs at least two replicas" fits in one rule.
- **`precondition`** in a resource's `lifecycle` block checks assumptions before Terraform plans that resource. **`postcondition`** checks the result, using `self`. Data sources support both, which is useful for checking something you looked up.
- **`check` blocks** run assertions after plan and apply, but only **warn**. Use them for health checks that must not block a deployment.

## Lifecycle rules protect resources
| Setting | What it does | Trap |
|---|---|---|
| `prevent_destroy = true` | Any plan that destroys the resource fails | Deleting the whole resource block removes the protection too |
| `create_before_destroy = true` | A replacement creates the new object first, then deletes the old one | Fixed unique names clash, so use `name_prefix`, as above |
| `ignore_changes = [tags]` | Ignores drift in the listed attributes | It also hides your own edits to them |
| `replace_triggered_by = [...]` | Replaces this resource when another resource changes | It refers to resources, not variables; wrap a variable in `terraform_data` |

## Worked example
This configuration bundles one settings file per service into a zip. It uses a dynamic `source` block, three validation rules and a postcondition. The `archive` provider and `terraform_data` run locally, so no cloud account is needed. Save as `main.tf`:

```hcl
terraform {
  required_version = ">= 1.9"

  required_providers {
    archive = {
      source  = "hashicorp/archive"
      version = "~> 2.8"
    }
  }
}

variable "env" {
  type = string

  validation {
    condition     = contains(["dev", "staging", "prod"], var.env)
    error_message = "env must be dev, staging or prod."
  }
}

variable "replicas" {
  type    = number
  default = 1

  validation {
    condition     = var.env != "prod" || var.replicas >= 2
    error_message = "prod needs at least 2 replicas."
  }
}

variable "services" {
  type = map(object({
    port   = number
    public = optional(bool, false)
  }))
  default = {
    content-service  = { port = 8081, public = true }
    progress-service = { port = 8083 }
  }

  validation {
    condition     = alltrue([for s in values(var.services) : s.port >= 1024 && s.port <= 65535])
    error_message = "Every port must be between 1024 and 65535."
  }
}

locals {
  public_services = [for name, s in var.services : name if s.public]
}

data "archive_file" "config" {
  type        = "zip"
  output_path = "${path.module}/out/config-${var.env}.zip"

  dynamic "source" {
    for_each = var.services
    content {
      filename = "${source.key}.env"
      content  = "SERVICE=${source.key}\nPORT=${source.value.port}\nENV=${var.env}\nREPLICAS=${var.replicas}\n"
    }
  }

  lifecycle {
    postcondition {
      condition     = self.output_size < 65536
      error_message = "The config bundle must stay under 64 KiB."
    }
  }
}

resource "terraform_data" "release" {
  input = {
    bundle = data.archive_file.config.output_sha256
    public = local.public_services
  }
}

output "release" {
  value = terraform_data.release.output
}
```

Plan for prod with the default single replica, then apply with two:

```bash
terraform init
terraform plan -var env=prod
terraform apply -auto-approve -var env=prod -var replicas=2
```

Expected output: the whole failed plan, then the apply from its first `Creating...` line (your `id` will differ):

```text
Planning failed. Terraform encountered an error while generating this plan.

╷
│ Error: Invalid value for variable
│ 
│   on main.tf line 21:
│   21: variable "replicas" {
│     ├────────────────
│     │ var.env is "prod"
│     │ var.replicas is 1
│ 
│ prod needs at least 2 replicas.
│ 
│ This was checked by the validation rule at main.tf:25,3-13.
╵
terraform_data.release: Creating...
terraform_data.release: Creation complete after 0s [id=72d53359-cd92-5b07-92d6-6e34816752ac]

Apply complete! Resources: 1 added, 0 changed, 0 destroyed.

Outputs:

release = {
  "bundle" = "72964fea7701af38012e302db4468393be7e8e4ea7c4fc9fcaab42085022cc72"
  "public" = [
    "content-service",
  ]
}
```

The cross-variable rule stopped the plan before anything was read or built, and the error shows both values. On the second run, the data source wrote `out/config-prod.zip` with one `.env` file per map key. Run `terraform plan` with the same variables again and it reports `No changes.`, because the zip's content, and so its hash, has not changed.

## Practice and self-review
1. Add `auth-service = { port = 80 }` to the `services` default and plan. Which rule fails, and what does the message show?
2. Change the postcondition to `self.output_size < 100` and plan. At which step does Terraform stop, and how is that different from a `validation` failure?
3. Add a `check` block asserting that `local.public_services` has at most one entry, then make both services public. Does the apply fail?
4. Rewrite the dynamic block as two literal `source` blocks. Which version would you rather review if the list never changed?
5. A teammate deletes a resource block that had `prevent_destroy = true`. What does the next plan do, and what would really protect a production database?

## References
- [Dynamic blocks](https://developer.hashicorp.com/terraform/language/expressions/dynamic-blocks)
- [For expressions](https://developer.hashicorp.com/terraform/language/expressions/for)
- [Custom conditions: validation, preconditions, postconditions and checks](https://developer.hashicorp.com/terraform/language/expressions/custom-conditions)
- [The lifecycle meta-argument](https://developer.hashicorp.com/terraform/language/meta-arguments/lifecycle)
