**Baseline:** Terraform CLI 1.17. **Prerequisites:** You can use a terminal and a text editor, and you know roughly what a server, a network and a database are. No cloud account is needed for this lesson.

## What you will learn
You will learn what Infrastructure as Code (IaC) is and why teams use it, how Terraform turns files into real infrastructure, and the four ideas the rest of this topic builds on: providers, resources, state, and plan and apply. You will install Terraform and watch it make a change, then decline to make it twice.

## Why Infrastructure as Code
Clicking through a cloud console works once. It fails as soon as you need the same setup again, for a second environment, a new region or a new colleague. Nobody remembers every setting, and nobody can review a click.

IaC describes servers, networks, databases and permissions in text files. That gives infrastructure the habits you already use for application code:

- **Version control.** Every change is a commit with an author and a reason, and you can see what the setup looked like last month.
- **Review.** A teammate reads the change in a pull request before it touches anything real.
- **Repeatability.** The same files build dev, staging and prod the same way.
- **Automation.** A CI pipeline can check and apply changes, so people stop running one-off commands.

The trap is treating IaC as a one-time import. If people keep changing things in the console, the files stop describing reality. That gap is called **drift**, and the testing lesson shows how to detect it.

## Declarative, not step by step
A shell script is **imperative**: "create a bucket, then add a tag". Run it twice and it may fail, or create two buckets.

Terraform is **declarative**. You describe the end state: "a bucket named `notes` with this tag exists". Terraform works out the steps. If the bucket is already right, it does nothing. If only the tag differs, it changes the tag. Running it again is safe, and that is what makes automation possible.

Terraform files are written in **HCL** (HashiCorp Configuration Language) and end in `.tf`. HCL is a configuration language with expressions, not a general-purpose programming language.

## How Terraform works
Four ideas carry the whole topic:

- **Providers** are plugins that talk to an API: `hashicorp/aws`, `hashicorp/azurerm`, `hashicorp/google`, `hashicorp/kubernetes` and thousands more. Terraform itself knows no cloud. `terraform init` downloads the providers your files ask for.
- **Resources** are the things you manage, such as a bucket, a virtual machine or a DNS record. Each one is a `resource` block.
- **State** is Terraform's record of which real object belongs to which resource block. By default it lives in `terraform.tfstate`. Without it, Terraform could not tell "already exists" from "must be created".
- **Plan and apply.** `terraform plan` compares your files, the state and the real world, then prints what it would add, change or destroy. `terraform apply` carries it out. Reading the plan before you apply is the most important habit in this topic.

Terraform is released under the Business Source License (BSL 1.1). **OpenTofu** is an open-source fork, hosted by the Linux Foundation, with the same language and workflow. Other IaC tools include AWS CloudFormation, and Pulumi, which uses general-purpose languages.

## Worked example
Install Terraform from the official install page. If you download the zip, check it against the release's `SHA256SUMS` file before you unzip it. Then run `terraform version`. It prints the version, such as `Terraform v1.17.3`, and your platform.

This example uses `terraform_data`, a resource built into Terraform, so it needs no cloud account and downloads no provider. Save it as `main.tf` in an empty folder:

```hcl
terraform {
  required_version = ">= 1.6"
}

resource "terraform_data" "greeting" {
  input = "hello, Terraform"
}

output "greeting" {
  value = terraform_data.greeting.output
}
```

Run the workflow, then ask for a plan a second time:

```bash
terraform init
terraform apply -auto-approve
terraform plan
```

Expected output, after the `init` messages (the `id` is random on every run):

```text
Terraform used the selected providers to generate the following execution
plan. Resource actions are indicated with the following symbols:
  + create

Terraform will perform the following actions:

  # terraform_data.greeting will be created
  + resource "terraform_data" "greeting" {
      + id     = (known after apply)
      + input  = "hello, Terraform"
      + output = (known after apply)
    }

Plan: 1 to add, 0 to change, 0 to destroy.

Changes to Outputs:
  + greeting = (known after apply)
terraform_data.greeting: Creating...
terraform_data.greeting: Creation complete after 0s [id=f43ec39f-e0a7-b2bd-25c0-8a7985f6a226]

Apply complete! Resources: 1 added, 0 changed, 0 destroyed.

Outputs:

greeting = "hello, Terraform"
terraform_data.greeting: Refreshing state... [id=f43ec39f-e0a7-b2bd-25c0-8a7985f6a226]

No changes. Your infrastructure matches the configuration.

Terraform has compared your real infrastructure against your configuration
and found no differences, so no changes are needed.
```

The apply creates one resource. The second plan finds nothing to do, because the state already records it. That is the declarative model at work. A new file, `terraform.tfstate`, now sits next to `main.tf`. `-auto-approve` skips the "yes" prompt: use it only in throwaway folders, and in pipelines that have already reviewed the plan.

## Practice and self-review
1. Change the text to `"hi, Terraform"` and run `terraform plan`. Which symbol marks the change, and is the resource replaced or updated in place?
2. Delete `terraform.tfstate` and run `terraform plan` again. What does Terraform now believe, and why would that be dangerous with a real cloud resource?
3. In two sentences, explain the difference between declarative and imperative infrastructure changes.
4. A colleague resized a database in the console last week. What is that gap called, and how would the next `terraform plan` show it?

## References
- [What is Terraform?](https://developer.hashicorp.com/terraform/intro)
- [Install Terraform](https://developer.hashicorp.com/terraform/install)
- [The terraform_data resource](https://developer.hashicorp.com/terraform/language/resources/terraform-data)
- [OpenTofu documentation](https://opentofu.org/docs/)
