**Baseline:** AWS Lambda `python3.14` runtime, API Gateway HTTP API (payload format 2.0), DynamoDB, AWS SAM CLI; handler tested locally on CPython 3.15. **Prerequisites:** the *Compute and storage* and *Databases, monitoring and cost* lessons, and basic Python.

## What you will learn
You will build a small API for `content-service` lessons: API Gateway calls a Lambda function that reads and writes DynamoDB. You will learn the limits that shape the design, and how to test a handler without an AWS account.

## How a Lambda function runs
Lambda runs your **handler** inside an **execution environment**. The first request to a new environment pays a **cold start**: Lambda loads your code and runs everything outside the handler. Later requests reuse the environment, so create SDK clients outside the handler, or lazily on first use. Never keep per-request data in globals.

Limits that shape the design:
- The function timeout defaults to 3 seconds and can be raised to 30 minutes on demand (the default). An HTTP API waits at most 30 seconds for its integration, so a synchronous API call must finish well inside that.
- Concurrency is shared by every function in a region. The default quota is 1,000, and new accounts start lower. Give critical functions **reserved concurrency**, so a noisy neighbour can't starve them.
- To cut cold starts, use **provisioned concurrency**, or **SnapStart** (Java 11+, Python 3.12+ and .NET 8+, on published versions only).

AWS docs now call these **Lambda Event Functions**, to tell them apart from the newer Web Functions.

## API Gateway and DynamoDB
An **HTTP API** is the simpler front door for Lambda; a **REST API** adds usage plans and request validation. With payload format 2.0, the method is in `requestContext.http.method`, path variables in `pathParameters`, and the body is a string in `body`. Return `statusCode`, `headers` and `body`.

Design the DynamoDB key around how you read: every request reads one lesson by `id`, so `id` is the partition key. On-demand mode (`PAY_PER_REQUEST`) needs no capacity planning. Traps:
- boto3 returns numbers as `Decimal`, which `json.dumps` rejects, and refuses `float` on write.
- `put_item` silently overwrites. A **condition expression** such as `attribute_not_exists(id)` makes it create-only.
- SQS, EventBridge and async invokes deliver **at least once**; failed async events are retried twice by default. Make handlers idempotent and send failures to a dead-letter queue. Use **Step Functions** for multi-step jobs.

The SAM template declares the table, the function, a least-privilege policy and two routes:

```yaml
AWSTemplateFormatVersion: "2010-09-09"
Transform: AWS::Serverless-2016-10-31
Resources:
  LessonsTable:
    Type: AWS::DynamoDB::Table
    Properties:
      BillingMode: PAY_PER_REQUEST
      AttributeDefinitions: [{ AttributeName: id, AttributeType: S }]
      KeySchema: [{ AttributeName: id, KeyType: HASH }]
  LessonsFunction:
    Type: AWS::Serverless::Function
    Properties:
      Runtime: python3.14
      Handler: lessons_api.handler
      CodeUri: src/
      Timeout: 10
      Environment:
        Variables: { TABLE_NAME: !Ref LessonsTable }
      Policies:
        - DynamoDBCrudPolicy: { TableName: !Ref LessonsTable }
      Events:
        Read: { Type: HttpApi, Properties: { Path: "/lessons/{id}", Method: GET } }
        Write: { Type: HttpApi, Properties: { Path: "/lessons/{id}", Method: PUT } }
Outputs:
  ApiUrl:
    Value: !Sub "https://${ServerlessHttpApi}.execute-api.${AWS::Region}.amazonaws.com"
```

Quote `"/lessons/{id}"`: inside a YAML flow map, an unquoted `{` is a parse error. `ServerlessHttpApi` is the API that SAM creates when an event names no `ApiId`.

## Worked example
Save as `src/lessons_api.py`. The block under `__main__` swaps in a fake table, so you can test locally.

```python
import json
import os
from decimal import Decimal

_table = None


def table():
    global _table
    if _table is None:  # runs once per execution environment, not per request
        import boto3
        _table = boto3.resource("dynamodb").Table(os.environ["TABLE_NAME"])
    return _table


def to_json(value):  # DynamoDB returns every number as a Decimal
    if isinstance(value, Decimal):
        return int(value) if value == value.to_integral_value() else float(value)
    raise TypeError(f"cannot serialise {type(value).__name__}")


def respond(status, body):
    return {"statusCode": status, "headers": {"content-type": "application/json"},
            "body": json.dumps(body, default=to_json)}


def handler(event, context):
    lesson_id = event["pathParameters"]["id"]
    method = event["requestContext"]["http"]["method"]
    if method == "GET":
        item = table().get_item(Key={"id": lesson_id}).get("Item")
        return respond(200, item) if item else respond(404, {"error": "not found"})
    if method == "PUT":
        body = json.loads(event.get("body") or "{}")
        try:
            table().put_item(
                Item={"id": lesson_id, "title": body["title"], "minutes": int(body.get("minutes", 0))},
                ConditionExpression="attribute_not_exists(id)")  # create only, never overwrite
        except table().meta.client.exceptions.ConditionalCheckFailedException:
            return respond(409, {"error": "already exists"})
        return respond(201, {"id": lesson_id})
    return respond(405, {"error": "method not allowed"})


if __name__ == "__main__":  # local test with a fake table: no AWS account needed
    from types import SimpleNamespace as NS

    class ConditionFailed(Exception):
        pass

    class FakeTable:
        meta = NS(client=NS(exceptions=NS(ConditionalCheckFailedException=ConditionFailed)))
        items = {}

        def get_item(self, Key):
            return {"Item": self.items[Key["id"]]} if Key["id"] in self.items else {}

        def put_item(self, Item, ConditionExpression):
            if Item["id"] in self.items:
                raise ConditionFailed()
            self.items[Item["id"]] = {k: Decimal(v) if isinstance(v, int) else v for k, v in Item.items()}

    _table = FakeTable()
    for method, body in [("GET", None), ("PUT", '{"title": "Pods", "minutes": 12}'),
                         ("PUT", '{"title": "Pods again"}'), ("GET", None), ("DELETE", None)]:
        event = {"pathParameters": {"id": "pods-101"},
                 "requestContext": {"http": {"method": method}}, "body": body}
        result = handler(event, None)
        print(method, result["statusCode"], result["body"])
```

Run `python src/lessons_api.py`. Expected output:

```text
GET 404 {"error": "not found"}
PUT 201 {"id": "pods-101"}
PUT 409 {"error": "already exists"}
GET 200 {"id": "pods-101", "title": "Pods", "minutes": 12}
DELETE 405 {"error": "method not allowed"}
```

To deploy, run `sam build`, then `sam deploy --guided`, and call `<ApiUrl>/lessons/pods-101` with `curl`. Clean up with `sam delete`.

## Practice and self-review
1. Remove `default=to_json` and run again. Which call fails, and why only that one?
2. The template has no `DELETE` route. When deployed, does a `DELETE` request ever reach your function?
3. A report job needs 20 minutes. Lambda allows it, so why is an HTTP API route still the wrong trigger?
4. An SQS consumer creates lessons and sometimes sees a message twice. How does the condition expression help?

## References
- [AWS Lambda Developer Guide](https://docs.aws.amazon.com/lambda/latest/dg/welcome.html)
- [Lambda integrations for HTTP APIs](https://docs.aws.amazon.com/apigateway/latest/developerguide/http-api-develop-integrations-lambda.html)
- [DynamoDB condition expressions](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/Expressions.ConditionExpressions.html)
- [AWS SAM Developer Guide](https://docs.aws.amazon.com/serverless-application-model/latest/developerguide/what-is-sam.html)
