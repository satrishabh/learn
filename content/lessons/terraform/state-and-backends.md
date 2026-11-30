## Remote state and locking

Local state breaks as soon as a team shares infrastructure. Store it remotely with locking:

```hcl
terraform {
  backend "s3" {
    bucket         = "my-tf-state"
    key            = "prod/network.tfstate"
    region         = "us-east-1"
    dynamodb_table = "tf-locks"
    encrypt        = true
  }
}
```

Equivalent backends exist for Azure (`azurerm` storage account) and GCP (`gcs` bucket).

## Commands and safety

Useful commands: `terraform state list`, `terraform import`, `terraform state mv`.

Never commit state files: they can contain secrets.