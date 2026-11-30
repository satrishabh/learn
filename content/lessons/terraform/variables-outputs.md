## Inputs, outputs and reuse

Hard-coded values do not scale. Use inputs and outputs:

```hcl
variable "env" {
  type    = string
  default = "dev"
}

locals {
  name = "app-${var.env}"
}

output "bucket_arn" {
  value = aws_s3_bucket.notes.arn
}
```

Set values with `-var env=prod`, a `terraform.tfvars` file, or `TF_VAR_env` environment variables.

## Create many similar resources

Use `count` and `for_each` to create many similar resources:

```hcl
resource "aws_s3_bucket" "logs" {
  for_each = toset(["web", "api"])
  bucket   = "${local.name}-${each.key}-logs"
}
```