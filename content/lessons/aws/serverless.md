## Serverless basics

Serverless means no servers to patch and paying per request.

```python
# handler.py
import json, boto3

table = boto3.resource('dynamodb').Table('lessons')

def handler(event, context):
    item = table.get_item(Key={'id': event['pathParameters']['id']}).get('Item')
    return {'statusCode': 200 if item else 404, 'body': json.dumps(item or {})}
```

## Event-driven design

A typical event-driven architecture:

- **API Gateway** to **Lambda** for HTTP
- **S3 upload** to **Lambda** for file processing
- **SQS / EventBridge** to decouple producers and consumers
- **Step Functions** to orchestrate multi-step workflows

Watch for cold starts (use provisioned concurrency or SnapStart for Java), 15-minute execution limits, and per-account concurrency limits. Deploy with Terraform, AWS SAM or CDK.