## Serverless on Azure

```python
# function_app.py (Python v2 model)
import azure.functions as func

app = func.FunctionApp()

@app.route(route='hello', auth_level=func.AuthLevel.ANONYMOUS)
def hello(req: func.HttpRequest) -> func.HttpResponse:
    return func.HttpResponse('Hello from Azure Functions')
```

## Integration services

Integration services:

| Service | Use |
|---|---|
| **Service Bus** | reliable queues and topics with ordering and dead-lettering |
| **Event Grid** | lightweight event routing (blob created, resource changed) |
| **Event Hubs** | high-throughput streaming, Kafka-compatible |
| **Logic Apps** | low-code workflows |

Use **Key Vault** for secrets and managed identities so code never handles credentials.