**Baseline:** AWS as documented in December 2026; AWS CLI v2. **Prerequisites:** The *Accounts, regions and IAM* and *VPC networking* lessons.

## What you will learn
How to choose between EC2, Lambda, ECS on Fargate and EKS, how S3, EBS and EFS differ, and how to work with S3 from the command line.

## Choosing compute
Start with the most managed option that fits, and move down only when you need control:

- **Lambda** runs a function per event. You pay per request and per millisecond of run time. Run on demand (the default), one invocation can last at most 30 minutes, raised from 15 in November 2026. The *Serverless* lesson goes deeper.
- **ECS on Fargate** runs containers without servers to manage. You pay for the vCPU and memory each task requests.
- **EKS** gives you the Kubernetes API. It adds an hourly charge per cluster, and you still own upgrades and add-ons.
- **EC2** is a virtual machine. You patch the OS. Linux instances are billed per second while running.

## Block, file and object storage
- **EBS** is a block volume, like a disk, attached to one instance. It lives in one AZ and survives a stop. A root volume is deleted on terminate by default. Snapshots back it up.
- **EFS** is a shared NFS file system. Many instances in several AZs mount it at once. You pay for the GB stored and, in the default Elastic throughput mode, for each GB read or written.
- **S3** stores objects in buckets over an HTTPS API. It is not a file system: `notes/` is a key prefix, not a folder. Bucket names are globally unique. To avoid clashes, you can create a bucket in your account regional namespace: its name ends in `-<account-id>-<region>-an`, which only your account can use. Reads after writes are strongly consistent. New buckets block public access and encrypt objects by default.

## Worked example
```bash
BUCKET=<unique-bucket-name>
aws s3 mb "s3://$BUCKET" --region <region>
echo "hello from s3" > hello.txt
aws s3 cp hello.txt "s3://$BUCKET/notes/hello.txt"
aws s3 ls "s3://$BUCKET" --recursive
aws s3 presign "s3://$BUCKET/notes/hello.txt" --expires-in 300
```

You should see `make_bucket: <unique-bucket-name>`, an `upload:` line, and a listing that shows `14` bytes for `notes/hello.txt`. `presign` prints a URL that anyone can use for five minutes. Run `curl "<url>"` and you get `hello from s3`. After it expires, S3 returns an error instead.

A few small objects cost a fraction of a cent. Clean up with `aws s3 rb "s3://$BUCKET" --force`, which deletes the objects and then the bucket.

## Practice and self-review
1. Pick storage for each: PostgreSQL data files on one EC2 instance; uploads shared by four web servers that expect a POSIX path; user avatars served to browsers.
2. A nightly job takes 40 minutes. Why is Lambda a poor fit, and what would you use?
3. You stop an EC2 instance for a week. What do you still pay for?

## References
- [Amazon EC2 documentation](https://docs.aws.amazon.com/ec2/)
- [Amazon S3 User Guide](https://docs.aws.amazon.com/AmazonS3/latest/userguide/Welcome.html)
- [AWS CLI s3 commands](https://docs.aws.amazon.com/cli/latest/reference/s3/)
