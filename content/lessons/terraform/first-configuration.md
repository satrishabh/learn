## Write your first configuration

Create `main.tf`:

```hcl
terraform {
  required_providers {
    aws = { source = "hashicorp/aws", version = "~> 5.0" }
  }
}

provider "aws" {
  region = "us-east-1"
}

resource "aws_s3_bucket" "notes" {
  bucket = "my-unique-notes-bucket-12345"
}
```

## Run the core workflow

Then run the core workflow:

```bash
terraform init     # download providers
terraform plan     # preview
terraform apply    # create
terraform destroy  # clean up
```

**Practice:** Create and destroy a bucket, then read the generated `terraform.tfstate`.