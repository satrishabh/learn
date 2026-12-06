**Baseline:** Terraform CLI 1.17, `hashicorp/local` 2.9, `hashicorp/random` 3.9 and `hashicorp/aws` 6.x. **Prerequisites:** What is Terraform and why IaC? Terraform installed.

## What you will learn
You will write a configuration from scratch, and learn what each block does. You will run the full workflow, `init`, `plan`, `apply` and `destroy`, see how Terraform orders resources that depend on each other, and know which generated files to commit.

## The blocks of a configuration
Terraform reads every `.tf` file in the current folder as one configuration, so the file names are up to you. Most projects start with `main.tf`. Three kinds of block appear in almost every project:

- The **`terraform` block** sets the Terraform version and lists `required_providers`. Each provider has a `source`, such as `hashicorp/aws`, and a version constraint.
- A **`provider` block** configures a provider, for example which AWS region to use. Credentials do not belong here: providers read them from the environment or a credentials file.
- A **`resource` block** declares one object to manage. `resource "aws_s3_bucket" "notes"` has a **type** (`aws_s3_bucket`, which also names the provider) and a **local name** (`notes`). Together they form the resource's **address**, `aws_s3_bucket.notes`, which plans, state and other blocks use.

Here is the shape for a real cloud resource. It needs an AWS account to apply, but `terraform validate` accepts it without one:

```hcl
terraform {
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 6.0"
    }
  }
}

provider "aws" {
  region = "eu-west-2"
}

resource "aws_s3_bucket" "notes" {
  bucket = "sarvaikam-notes-asha-2026"

  tags = {
    project = "sarvaikam"
  }
}
```

By default, S3 bucket names are shared across all AWS accounts, so a copied name will clash with someone else's. Since March 2026 you can opt in to your **account regional namespace** instead: the name ends in your account ID, Region and `-an`, such as `notes-123456789012-eu-west-2-an`, and no other account can create it. In the AWS provider (6.37 and later), set `bucket_namespace = "account-regional"` on the bucket.

## Version constraints and the lock file
`~> 6.0` means "6.0 or newer, but below 7.0". Major versions of a provider can break your code, so always pin at least the major version. Without a constraint, `init` takes the newest release.

`terraform init` downloads providers into the hidden `.terraform` folder and writes **`.terraform.lock.hcl`**. The lock file records the exact version chosen and its checksums. **Commit the lock file**, so teammates and CI install the same provider build. Run `terraform init -upgrade` when you want newer versions within your constraints. Do not commit `.terraform`, which is a download cache.

## References between resources set the order
When one resource uses another's attribute, such as `random_pet.suffix.id`, Terraform creates the referenced one first. You rarely write the order yourself, because Terraform builds a dependency graph from references. Independent resources are created in parallel.

Some values are only known after creation, such as a generated ID. Plans show them as `(known after apply)`.

## Worked example
This example uses two providers that need no account. `random_pet` generates a name, and `local_file` writes a file on your machine, standing in for a cloud resource. Save as `main.tf` in an empty folder:

```hcl
terraform {
  required_version = ">= 1.6"

  required_providers {
    local = {
      source  = "hashicorp/local"
      version = "~> 2.9"
    }
    random = {
      source  = "hashicorp/random"
      version = "~> 3.9"
    }
  }
}

resource "random_pet" "suffix" {
  length = 2
}

resource "local_file" "notes" {
  filename = "${path.module}/notes-${random_pet.suffix.id}.txt"
  content  = "Notes for the sarvaikam content-service.\n"
}
```

`init` prints `Installed hashicorp/local v2.9.1 (signed by HashiCorp)` and the same for `random`, then creates the lock file. Save the plan to a file, so apply does exactly what you reviewed:

```bash
terraform init
terraform plan -out tfplan
terraform apply tfplan
terraform state list
```

Expected output of the last two commands (the pet name is random):

```text
random_pet.suffix: Creating...
random_pet.suffix: Creation complete after 0s [id=new-hare]
local_file.notes: Creating...
local_file.notes: Creation complete after 0s [id=77588fb1ce0fd5340eeff702c0b652ab5ff22d83]

Apply complete! Resources: 2 added, 0 changed, 0 destroyed.
local_file.notes
random_pet.suffix
```

`random_pet` is created first, because the file name refers to it. The new file `notes-new-hare.txt` contains the text. Run `terraform plan` again and it reports `No changes.` Finally, `terraform destroy` shows a plan with `-` for each resource, asks for `yes`, and deletes the file and the pet name in reverse order. It also leaves `terraform.tfstate.backup`, the state from before the last change.

## Practice and self-review
1. Open `terraform.tfstate` after the apply. Find the pet name and the file's `content_sha1`. Why must this file never be edited by hand?
2. Delete the generated text file by hand, then run `terraform plan`. What does Terraform propose, and why?
3. Change `length = 2` to `3` and run `terraform plan`. Why is the file replaced as well as the pet?
4. Which of these belong in Git: `main.tf`, `.terraform.lock.hcl`, `.terraform/`, `terraform.tfstate`, `tfplan`? Give a reason for each.

## References
- [Terraform language: resources](https://developer.hashicorp.com/terraform/language/resources)
- [Dependency lock file](https://developer.hashicorp.com/terraform/language/files/dependency-lock)
- [Version constraints](https://developer.hashicorp.com/terraform/language/expressions/version-constraints)
- [Core Terraform workflow](https://developer.hashicorp.com/terraform/intro/core-workflow)
- [Namespaces for S3 general purpose buckets](https://docs.aws.amazon.com/AmazonS3/latest/userguide/gpbucketnamespaces.html)
