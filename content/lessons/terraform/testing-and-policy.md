**Baseline:** Terraform CLI 1.17 (`terraform test` needs 1.6 or later, `mock_provider` 1.7 or later), `hashicorp/local` 2.9. **Prerequisites:** Modules and team workflows, and Advanced HCL (validation and conditional expressions).

## What you will learn
You will build a layered safety net for infrastructure code: fast static checks, native tests written in `.tftest.hcl` files, policy as code that blocks unsafe plans, and scheduled drift detection. You will write and run a test suite that checks a module's rules without touching a cloud account.

## Layers, from cheapest to most realistic
Treat infrastructure like application code and test it before it reaches production. Each layer catches different mistakes, and the cheap ones run first:

| Layer | Tools | Catches | Speed |
|---|---|---|---|
| Static checks | `terraform fmt -check`, `terraform validate`, `tflint` | Syntax, wrong types, unknown arguments, provider-specific mistakes | Seconds |
| Security scanning | `checkov`, `trivy config` | Public buckets, missing encryption, open security groups | Seconds |
| Unit tests | `terraform test` with `command = plan` or mocks | Your module's logic: names, counts, conditionals | Seconds |
| Integration tests | `terraform test` with `command = apply` in a sandbox account | Things only the real API rejects | Minutes, and costs money |
| Policy as code | Conftest (OPA), Sentinel, Terraform Policy | Changes that break organisation rules | Seconds, on every plan |

`terraform validate` checks that the configuration is internally consistent. It does not call any cloud API, so it cannot tell you that a bucket name is taken or an instance type does not exist in your region.

## Native tests with terraform test
Test files end in `.tftest.hcl` and live in the module root or a `tests/` folder. `terraform test` runs each file's `run` blocks in order:

- **`command = plan`** plans only. It is fast, needs no real resources, and suits checks of names and logic. Values that are only known after apply cannot be asserted in a plan.
- **`command = apply`** is the default. It creates real resources, runs the assertions, then destroys everything the file created at the end.
- **`assert`** blocks hold a `condition` and an `error_message`, like a validation block. They can read resources, outputs and locals.
- **`expect_failures`** turns an expected error into a pass, for example a variable's validation rule rejecting bad input. Test the rules that protect you, not only the happy path.
- **`mock_provider "aws" {}`** in a test file replaces the real provider with one that invents values. Apply-style tests then run without credentials.

## Policy as code and drift detection
Tests check that **your module** behaves as designed. Policy checks that **any change** follows the organisation's rules, such as "no public buckets" or "never delete a production database", whoever wrote the code.

- **Conftest** runs Open Policy Agent (OPA) policies, written in Rego, against the plan in JSON form.
- **Sentinel** is built into HCP Terraform and Terraform Enterprise.
- **Terraform Policy** became generally available in Terraform 1.17, run with the `-policies` option of `plan` and `apply`. See its documentation before you adopt it.

A Conftest check in CI looks like this:

```bash
terraform plan -out plan.out
terraform show -json plan.out > plan.json
conftest test plan.json
```

A Rego rule in `policy/` that blocks any plan that deletes a bucket:

```rego
package main

deny contains msg if {
	some rc in input.resource_changes
	rc.type == "aws_s3_bucket"
	"delete" in rc.change.actions
	msg := sprintf("%s would be deleted", [rc.address])
}
```

Every planned change appears in `resource_changes`, with an `address`, a `type` and a `change.actions` list such as `["create"]` or `["delete", "create"]` for a replacement.

**Drift detection:** schedule `terraform plan -detailed-exitcode` nightly. Exit code 0 means no changes, 1 means an error, and 2 means the real world no longer matches the code, perhaps because someone changed it by hand. Alert on 2.

**OpenTofu** runs the same `.tftest.hcl` files with `tofu test`, so most of this lesson applies to both tools.

## Worked example
The module's rule: production always runs at least two replicas, and only three environment names are allowed. Save as `main.tf`:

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
  type = string

  validation {
    condition     = contains(["dev", "staging", "prod"], var.env)
    error_message = "env must be dev, staging or prod."
  }
}

variable "replicas" {
  type    = number
  default = 1
}

locals {
  # Production always runs at least two replicas.
  replicas = var.env == "prod" ? max(var.replicas, 2) : var.replicas
}

resource "local_file" "settings" {
  filename = "${path.module}/out/${var.env}.env"
  content  = "ENV=${var.env}\nREPLICAS=${local.replicas}\n"
}

output "replicas" {
  value = local.replicas
}
```

Save the tests as `tests/settings.tftest.hcl`:

```hcl
run "prod_gets_at_least_two_replicas" {
  command = plan

  variables {
    env      = "prod"
    replicas = 1
  }

  assert {
    condition     = output.replicas == 2
    error_message = "prod must run at least two replicas"
  }
}

run "rejects_unknown_env" {
  command = plan

  variables {
    env = "qa"
  }

  expect_failures = [var.env]
}

run "writes_the_file" {
  variables {
    env = "dev"
  }

  assert {
    condition     = local_file.settings.content == "ENV=dev\nREPLICAS=1\n"
    error_message = "unexpected file content"
  }
}
```

```bash
terraform init
terraform test
```

Expected output (on Windows the path shows `\` instead of `/`):

```text
tests/settings.tftest.hcl... in progress
  run "prod_gets_at_least_two_replicas"... pass
  run "rejects_unknown_env"... pass
  run "writes_the_file"... pass
tests/settings.tftest.hcl... tearing down
tests/settings.tftest.hcl... pass

Success! 3 passed, 0 failed.
```

The third run uses the default `command = apply`, so it really wrote `out/dev.env`. "Tearing down" is Terraform destroying it again. With a cloud provider, that is real infrastructure created and deleted, which is why apply tests belong in a sandbox account.

## Practice and self-review
1. Change the local to `replicas = var.replicas` and run `terraform test`. Which run fails, and what message does it print?
2. Add a run that passes `env = "staging"` and `replicas = 3`, and asserts that the output is 3.
3. Remove `expect_failures` from `rejects_unknown_env`. Why does the run now fail, although the validation works?
4. Write a Rego rule that denies any `aws_s3_bucket` change whose `change.after.tags` has no `project` key.
5. Your nightly drift job exits with 2. List the steps you take before anyone runs `apply`.

## References
- [Terraform tests](https://developer.hashicorp.com/terraform/language/tests)
- [Mocks in Terraform tests](https://developer.hashicorp.com/terraform/language/tests/mocking)
- [JSON output format](https://developer.hashicorp.com/terraform/internals/json-format)
- [Conftest](https://www.conftest.dev/)
