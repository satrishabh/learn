**Baseline:** AWS as documented in December 2026; AWS CLI v2 with IAM Identity Center. **Prerequisites:** A terminal, the AWS CLI v2 installed, and access to an AWS account.

## What you will learn
How accounts, regions and availability zones fit together, how IAM decides whether a request is allowed, and how to sign in to the CLI without long-lived keys.

## Accounts, regions and availability zones
An **account** is the boundary for billing, resources and security. Use separate accounts for production and development, grouped with AWS Organizations, to contain mistakes.

A **region**, such as `eu-west-1`, is a geographic area. Each region contains several **availability zones** (AZs): separate data centers with their own power and networking. Most services are regional, and your data stays in the region you choose. IAM is global.

## How IAM decides
Every API call is made by a **principal**: the root user, an IAM user, or a **role**. A role has no password. It is assumed, and AWS STS returns temporary credentials that expire.

Permissions come from JSON **policies**:

```json
{
  "Version": "2012-10-17",
  "Statement": [{
    "Effect": "Allow",
    "Action": "s3:GetObject",
    "Resource": "arn:aws:s3:::<bucket-name>/reports/*"
  }]
}
```

Evaluation follows three rules. Everything is denied by default. A request needs an explicit `Allow`. Any explicit `Deny` wins over every `Allow`.

## Protect the account from day one
- Turn on MFA for the root user, create no access keys for it, and use it only for the few tasks that require it.
- Give people **IAM Identity Center** (SSO) access. They get short-lived credentials for a chosen account and permission set.
- Give workloads roles: an instance profile on EC2, an execution role on Lambda. Leaked access keys are abused quickly.

## Worked example
```bash
aws configure sso
aws sts get-caller-identity --profile <profile-name>
aws ec2 describe-availability-zones --region eu-west-1 \
  --query "AvailabilityZones[].ZoneName" --output text --profile <profile-name>
```

`aws configure sso` asks for your start URL and SSO region, opens a browser to approve, then lets you pick an account, a role and a profile name. `get-caller-identity` needs no permissions and prints your `Account` and an `Arn` such as `arn:aws:sts::<account-id>:assumed-role/AWSReservedSSO_<permission-set>_<id>/<you>`. The last command prints zone names such as `eu-west-1a eu-west-1b eu-west-1c`. When the session expires, run `aws sso login --profile <profile-name>`. Nothing here creates billable resources.

## Practice and self-review
1. Another policy attached to the same role denies `s3:*` on that bucket. Can the role still read `reports/q1.csv`? Why?
2. Run the AZ command for two other regions and compare the counts.
3. Explain why an EC2 instance should use a role instead of keys in `~/.aws/credentials`.

## References
- [IAM User Guide](https://docs.aws.amazon.com/IAM/latest/UserGuide/introduction.html)
- [Policy evaluation logic](https://docs.aws.amazon.com/IAM/latest/UserGuide/reference_policies_evaluation-logic.html)
- [Configure the CLI with IAM Identity Center](https://docs.aws.amazon.com/cli/latest/userguide/cli-configure-sso.html)
