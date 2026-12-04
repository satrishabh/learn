**Baseline:** Terraform CLI 1.17, `hashicorp/local` 2.9; the S3 backend example needs `use_lockfile`, added in Terraform 1.10 and generally available from 1.11. **Prerequisites:** Variables, outputs and locals.

## What you will learn
You will learn what the state file holds and why Terraform needs it, why local state breaks for a team, and how a remote backend with locking fixes that. You will also refactor safely: rename a resource with a `moved` block instead of letting Terraform destroy and recreate it.

## What state is for
State maps each resource address in your code, such as `aws_s3_bucket.notes`, to a real object ID, such as the bucket's name. It also caches every attribute and records dependencies, so Terraform can plan a destroy in the right order after you delete a block.

Three consequences follow:

- **State is the source of truth for ownership.** If a resource is missing from state, Terraform thinks it does not exist and plans to create it again.
- **State holds secrets in plain text**: database passwords, private keys, anything a provider returns. `sensitive = true` only hides values on screen. Never commit state to Git, and restrict who can read the backend.
- **Never edit the file by hand.** Use the `terraform state` commands, or the configuration blocks below.

## Remote state and locking
Local state breaks as soon as a team shares infrastructure. Each person has their own copy, and two people who apply at once overwrite each other's work. A **backend** stores state remotely, and **locking** lets only one operation write at a time.

```hcl
terraform {
  backend "s3" {
    bucket       = "my-tf-state"
    key          = "prod/network.tfstate"
    region       = "us-east-1"
    use_lockfile = true
    encrypt      = true
  }
}
```

`use_lockfile = true` locks the state with a lock file in the same S3 bucket. Older configurations use a DynamoDB table (`dynamodb_table`) for locking. Terraform 1.11 deprecated that argument when S3 locking became generally available, so use `use_lockfile` in new code. Turn on bucket versioning too, so you can recover an earlier state after a bad apply.

Equivalent backends exist for Azure (`azurerm`, a storage account container) and Google Cloud (`gcs`, a bucket). HCP Terraform stores and locks state for you.

Traps to know:

- **A backend block cannot use variables.** Leave values out and pass them at init time instead: `terraform init -backend-config=prod.s3.tfbackend`. This is called partial configuration.
- **Changing the backend needs `terraform init` again.** Terraform offers to copy existing state across. Read the prompt carefully.
- **A crashed run can leave a lock behind.** `terraform force-unlock <ID>` removes it. Use it only after you are sure no one else is running.

## Changing state safely
Real projects get refactored, and Terraform needs to be told when an address changes:

- **`moved` block:** renaming `local_file.notes` to `local_file.readme` looks to Terraform like "destroy one, create another". A `moved { from = ..., to = ... }` block says it is the same object. It goes through code review like any change, which is why it beats the older `terraform state mv` command.
- **`import` block:** adopts an object created outside Terraform, such as a bucket someone made in the console. Write `import { to = aws_s3_bucket.notes, id = "my-bucket" }` and the matching `resource` block, then plan.
- **`removed` block:** with `lifecycle { destroy = false }` inside, it stops managing a resource without destroying it. Without that setting, the plan destroys the object.
- **Read-only commands:** `terraform state list` lists addresses, and `terraform state show <address>` prints one resource's recorded attributes.

## Worked example
Save as `main.tf`, then run `terraform init` and `terraform apply -auto-approve`:

```hcl
terraform {
  required_providers {
    local = {
      source  = "hashicorp/local"
      version = "~> 2.9"
    }
  }
}

resource "local_file" "notes" {
  filename = "${path.module}/notes.txt"
  content  = "state demo\n"
}
```

`terraform state list` prints `local_file.notes`. Now rename the resource to `readme`: change the line to `resource "local_file" "readme" {` and run `terraform plan`. The plan says `local_file.notes will be destroyed` and `local_file.readme will be created`. On a database, that would mean data loss.

Add this block to the end of `main.tf`, then plan again:

```hcl
moved {
  from = local_file.notes
  to   = local_file.readme
}
```

Expected output of `terraform plan`. A `local_file` id is the SHA-1 of the file's content, so yours is the same:

```text
local_file.readme: Refreshing state... [id=44e8fd7172944c50f1f4eebae81f8bb2a64f1731]

Terraform will perform the following actions:

  # local_file.notes has moved to local_file.readme
    resource "local_file" "readme" {
        id                   = "44e8fd7172944c50f1f4eebae81f8bb2a64f1731"
        # (10 unchanged attributes hidden)
    }

Plan: 0 to add, 0 to change, 0 to destroy.

─────────────────────────────────────────────────────────────────────────────

Note: You didn't use the -out option to save this plan, so Terraform can't
guarantee to take exactly these actions if you run "terraform apply" now.
```

Nothing is destroyed. Apply it, and `terraform state list` prints `local_file.readme`. Keep the `moved` block until every copy of the state, in every environment, has been applied with it.

## Practice and self-review
1. Run `terraform state show local_file.readme`. Which attributes did Terraform record that are not in your code?
2. Delete `notes.txt` by hand, then plan. Compare this with deleting `terraform.tfstate`. Which one is worse, and why?
3. Write a partial S3 backend: keep only `use_lockfile` and `encrypt` in the block, and put `bucket`, `key` and `region` in a `prod.s3.tfbackend` file.
4. Two engineers run `terraform apply` on the same state at the same moment. Describe what happens with a lock, and what could happen without one.

## References
- [Purpose of Terraform state](https://developer.hashicorp.com/terraform/language/state/purpose)
- [S3 backend](https://developer.hashicorp.com/terraform/language/backend/s3)
- [Refactoring with moved blocks](https://developer.hashicorp.com/terraform/language/modules/develop/refactoring)
- [Import existing resources](https://developer.hashicorp.com/terraform/language/import)
