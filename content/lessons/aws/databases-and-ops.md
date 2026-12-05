**Baseline:** AWS as documented in December 2026; AWS CLI v2. **Prerequisites:** The *VPC networking* and *Compute and storage* lessons.

## What you will learn
How to choose a managed database, and how CloudWatch, CloudTrail and billing tools show what your system does, who changed it, and what it costs.

## Managed databases
- **RDS** runs PostgreSQL, MySQL, MariaDB, Oracle, SQL Server or Db2. AWS patches the engine and takes automated backups, kept 1 to 35 days, so you can restore to a point in that window as a new DB instance. RDS ships transaction logs to S3 every five minutes, so the latest restorable time is usually a few minutes behind. **Multi-AZ** keeps a standby in another AZ and fails over automatically, typically in one to two minutes.
- **Aurora** is MySQL- and PostgreSQL-compatible. It keeps six copies of your data across three AZs.
- **DynamoDB** is a key-value and document store. You design keys around your access patterns.
- **ElastiCache** is an in-memory cache (Valkey, Redis OSS, Memcached).

Place databases in private subnets, reachable only from the app's security group. Multi-AZ protects you from an AZ failure, not from a bad `DELETE`. Backups do that.

## Observe with CloudWatch and CloudTrail
**CloudWatch** collects metrics, logs and alarms. EC2 sends CPU and network metrics every five minutes by default. Memory and disk usage need the CloudWatch agent. Log groups keep data forever unless you set a retention period. Alarms notify an SNS topic.

**CloudTrail** records API calls: who did what, from where, and when. Event history shows the last 90 days of management events at no cost. Create a trail to keep them longer in S3.

## Watch the bill
Cost Explorer shows spend by service and tag. Budgets alert you before a limit is reached; the *Well-Architected* lesson creates one. Common surprises are NAT Gateways, idle RDS instances, unattached EBS volumes and log storage.

## Worked example
```bash
aws cloudtrail lookup-events \
  --lookup-attributes AttributeKey=EventName,AttributeValue=CreateVpc \
  --max-results 5 \
  --query "Events[].[EventTime,Username,EventName]" --output table
aws logs create-log-group --log-group-name /lesson/demo
aws logs put-retention-policy --log-group-name /lesson/demo --retention-in-days 7
aws logs describe-log-groups --log-group-name-prefix /lesson/demo \
  --query "logGroups[].[logGroupName,retentionInDays]" --output text
```

If you ran the VPC lesson's example in this region, the table shows that `CreateVpc` call and the identity that made it. Otherwise try `RunInstances`. The last command prints `/lesson/demo	7`. An empty log group costs nothing. Remove it with `aws logs delete-log-group --log-group-name /lesson/demo`.

## Practice and self-review
1. Choose a database: orders with joins and transactions; a session store with expiry; profile lookups by ID at very high volume.
2. Create an alarm for EC2 `CPUUtilization` above 80% for three 5-minute periods.
3. Someone stopped a production instance last night. Find out who, using only CloudTrail.

## References
- [Amazon RDS User Guide](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/Welcome.html)
- [Amazon CloudWatch User Guide](https://docs.aws.amazon.com/AmazonCloudWatch/latest/monitoring/WhatIsCloudWatch.html)
- [AWS CloudTrail User Guide](https://docs.aws.amazon.com/awscloudtrail/latest/userguide/cloudtrail-user-guide.html)
