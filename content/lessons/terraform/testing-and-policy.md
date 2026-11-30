## Test infrastructure like code

Treat infrastructure like application code: test it before it reaches production.

**1. Static checks (seconds)**

```bash
terraform fmt -check -recursive
terraform validate
tflint --recursive
checkov -d .          # or: trivy config .
```

**2. Native tests (Terraform 1.6+)** live in `*.tftest.hcl`:

```hcl
run "bucket_is_encrypted" {
  command = plan
  variables { env = "dev" }

  assert {
    condition     = aws_s3_bucket.notes.bucket != ""
    error_message = "bucket name must be set"
  }
}
```

Run with `terraform test`. Use `command = apply` for real integration tests in a sandbox account.

## Policy checks in CI

**3. Policy as code** blocks unsafe changes in CI:

- **OPA / Conftest**: write Rego policies against `terraform show -json plan.out`
- **Sentinel**: built into HCP Terraform / Terraform Enterprise

```bash
terraform plan -out plan.out
terraform show -json plan.out > plan.json
conftest test plan.json
```

**4. Drift detection:** schedule `terraform plan -detailed-exitcode` nightly. Exit code 2 means something changed outside Terraform.

**OpenTofu** is an open-source fork of Terraform with the same workflow; most of this lesson applies to both.