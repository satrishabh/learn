## Remote state and locking

Local state breaks as soon as a team shares infrastructure. Store it remotely with locking:

```hcl
terraform {
  backend "s3" {
    bucket         = "my-tf-state"
    key            = "prod/network.tfstate"
    region         = "us-east-1"
    use_lockfile   = true
    encrypt        = true
  }
}
```

`use_lockfile = true` locks the state with a lock file in the same S3 bucket. Older configurations use a DynamoDB
table (`dynamodb_table`) for locking. The S3 backend now marks that argument as deprecated, so use
`use_lockfile` in new code.

Equivalent backends exist for Azure (`azurerm` storage account) and GCP (`gcs` bucket).

## Commands and safety

Useful commands: `terraform state list`, `terraform import`, `terraform state mv`.

Never commit state files: they can contain secrets.