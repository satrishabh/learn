## Logic in HCL

Real modules need logic. HCL gives you expressions without becoming a full programming language.

**Input validation** fails fast with a clear message:

```hcl
variable "env" {
  type = string
  validation {
    condition     = contains(["dev", "staging", "prod"], var.env)
    error_message = "env must be dev, staging or prod."
  }
}
```

## Repeat nested blocks

**Dynamic blocks** generate repeated nested blocks:

```hcl
variable "ports" { default = [80, 443] }

resource "aws_security_group" "web" {
  name = "web"
  dynamic "ingress" {
    for_each = var.ports
    content {
      from_port   = ingress.value
      to_port     = ingress.value
      protocol    = "tcp"
      cidr_blocks = ["0.0.0.0/0"]
    }
  }
}
```

**Useful expressions:**

| Need | Expression |
|---|---|
| Conditional | `var.env == "prod" ? 3 : 1` |
| Transform a list | `[for s in var.names : upper(s)]` |
| Build a map | `{ for s in var.names : s => length(s) }` |
| Safe lookup | `lookup(var.sizes, var.env, "small")` |
| Fallback | `coalesce(var.override, local.default)` |

**Lifecycle rules** protect critical resources:

```hcl
lifecycle {
  prevent_destroy       = true
  create_before_destroy = true
  ignore_changes        = [tags["LastModified"]]
}
```

**Practice:** Write a module that takes a list of bucket names and creates encrypted buckets with `for_each`, rejecting names longer than 40 characters.