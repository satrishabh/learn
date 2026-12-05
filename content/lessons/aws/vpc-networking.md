**Baseline:** AWS as documented in December 2026; AWS CLI v2. **Prerequisites:** The *Accounts, regions and IAM* lesson, and CIDR notation such as `10.0.0.0/16`.

## What you will learn
How a VPC, its subnets and route tables decide what can reach the internet, and how security groups differ from network ACLs.

## Address space and subnets
A **VPC** is a private network in one region. It spans every AZ in that region. You split its CIDR block into **subnets**. Each subnet lives in exactly one AZ, so use at least two.

AWS reserves five addresses in every subnet: the first four and the last. A `/24` therefore gives you 251 usable addresses, not 256.

## What makes a subnet public
"Public" is not a checkbox. It is the **route table**:

- A **public subnet** has a route `0.0.0.0/0` to an **Internet Gateway**, and its instances need public IP addresses.
- A **private subnet** sends `0.0.0.0/0` to a **NAT Gateway**. Instances can connect out, but nothing can connect in.

A NAT Gateway is zonal by default: it sits in a public subnet in one AZ, so you need one per AZ for resilience. A **regional** NAT Gateway (`--availability-mode regional`) needs no public subnet: it expands to each AZ where your workloads run, and contracts from AZs that have none. Either way it is billed per hour and per GB processed. It is a common surprise cost. Free gateway endpoints keep S3 and DynamoDB traffic off it.

## Security groups and network ACLs
A **security group** is attached to a network interface. It is stateful, so return traffic is allowed automatically. It has allow rules only. A new group denies all inbound and allows all outbound. A rule can name another group as its source: "the database group allows port 5432 from the app group".

A **network ACL** applies to a whole subnet. It is stateless, with numbered allow and deny rules checked lowest first, so return traffic on ephemeral ports (1024-65535) needs its own rule. Most teams leave the default NACL, which allows everything.

## Worked example
```bash
VPC_ID=$(aws ec2 create-vpc --cidr-block 10.0.0.0/16 --query Vpc.VpcId --output text)
SUBNET_ID=$(aws ec2 create-subnet --vpc-id "$VPC_ID" --cidr-block 10.0.1.0/24 \
  --availability-zone <az-name> --query Subnet.SubnetId --output text)
aws ec2 describe-subnets --subnet-ids "$SUBNET_ID" \
  --query "Subnets[0].AvailableIpAddressCount"
aws ec2 describe-route-tables --filters Name=vpc-id,Values="$VPC_ID" \
  --query "RouteTables[].Routes[]"
```

You should see `251`, then a single route: `10.0.0.0/16` to `local`. With no route to the internet, this subnet is private. VPCs and subnets cost nothing. Clean up with `aws ec2 delete-subnet --subnet-id "$SUBNET_ID"`, then `aws ec2 delete-vpc --vpc-id "$VPC_ID"`.

## Practice and self-review
1. Plan public and private subnets in three AZs inside a `/16`.
2. A NACL allows inbound TCP 443, yet HTTPS clients time out. Why?
3. Why is "allow 5432 from the app security group" better than "allow 5432 from 10.0.0.0/16"?

## References
- [Amazon VPC User Guide](https://docs.aws.amazon.com/vpc/latest/userguide/what-is-amazon-vpc.html)
- [NAT gateways](https://docs.aws.amazon.com/vpc/latest/userguide/vpc-nat-gateway.html)
