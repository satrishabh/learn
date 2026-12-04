**Baseline:** Azure Functions runtime 4.x with the Python v2 programming model on the Flex Consumption plan, Azure Service Bus (Standard tier) and Azure Event Grid; the simulation runs on CPython 3.15. **Prerequisites:** the *Compute and containers* and *Data services and monitoring* lessons, and basic Python.

## What you will learn
You will choose between Azure's messaging services, wire a function to a Service Bus queue and to Event Grid, and see how peek-lock delivery, retries and dead-lettering behave. The running example is `progress-service` saving lesson progress from queued messages.

## Functions: plans and triggers
A function app runs functions that start from a **trigger**: HTTP, a timer, a queue message or an event. Pick the hosting plan first:

- **Flex Consumption** is the plan Microsoft recommends for new serverless apps. It scales to zero, scales out per function, supports virtual network integration, and can keep "always ready" instances to cut cold starts.
- **Premium** keeps warm instances and suits apps that run nearly all the time.
- The old **Consumption** plan is legacy. Its Linux option gets no new features or language versions and retires on
  30 September 2028. Don't start new apps on it.

Two limits catch people. An HTTP-triggered function must respond within 230 seconds, whatever the timeout setting, so long work belongs behind a queue. And Python apps run only on Linux.

In the v2 model, decorators declare triggers in `function_app.py`:

```python
import json
import logging

import azure.functions as func

from progress import handle

app = func.FunctionApp()


@app.service_bus_queue_trigger(arg_name="msg", queue_name="progress-events",
                               connection="ServiceBusConnection")
def save_progress(msg: func.ServiceBusMessage):
    result = handle({"id": msg.message_id, "body": json.loads(msg.get_body())})
    logging.info("%s (delivery %d)", result, msg.delivery_count)


@app.event_grid_trigger(arg_name="event")
def lesson_uploaded(event: func.EventGridEvent):
    logging.info("new blob: %s", event.subject)
```

`connection="ServiceBusConnection"` names an app setting, not a secret. Set `ServiceBusConnection__fullyQualifiedNamespace` to `<namespace>.servicebus.windows.net`, and give the app's managed identity the **Azure Service Bus Data Receiver** role. Then there is no connection string to leak.

## Which messaging service?
| Service | Model | Use it for |
|---|---|---|
| **Service Bus** | Queues and topics; consumers pull | Business commands that must not be lost: dead-lettering, sessions for ordering, duplicate detection |
| **Event Grid** | Push of small events to subscribers | Reacting to things that happened: a blob was created, a resource changed |
| **Event Hubs** | Partitioned stream, Kafka-compatible | High-volume telemetry and clickstreams that many readers replay |
| **Logic Apps** | Low-code workflows | Connecting SaaS systems with little code |

A message is a request ("save this progress"); an event is a fact ("a blob was created"). Basic-tier Service Bus has queues only; topics need Standard or Premium.

## Delivery, retries and dead letters
**Service Bus** hands a Functions trigger each message under a **peek-lock**. If the function succeeds, the runtime completes the message. If it throws, the runtime abandons it, the delivery count goes up, and the message is delivered again. After the maximum delivery count (default 10), Service Bus moves it to the queue's **dead-letter queue** (`<queue>/$deadletterqueue`) with the reason `MaxDeliveryCountExceeded`. Nothing cleans that queue up: alert on its length and replay messages after a fix. The default lock lasts 1 minute (maximum 5), and the Functions runtime renews it while your code runs.

**Event Grid** pushes each event at least once, in no guaranteed order. It retries with back-off for up to 30 attempts or 24 hours by default. Dead-lettering is off by default, so without a storage container for dead letters, undeliverable events are dropped.

Both services can deliver the same message twice, so handlers must be **idempotent**: record each message ID and skip ones you have already processed.

## Worked example
This simulation of peek-lock delivery uses the same `handle` function that the trigger above imports. Save it as `progress.py`:

```python
"""Simulate Service Bus peek-lock delivery to see why handlers must be idempotent."""
from collections import deque

MAX_DELIVERY_COUNT = 10            # the Service Bus default
processed = set()                  # in production: a table with a unique key


def handle(message):               # the logic the Functions trigger calls
    if message["id"] in processed:
        return "duplicate, skipped"
    lesson = message["body"].get("lessonId")
    if lesson is None:
        raise ValueError("missing lessonId")
    processed.add(message["id"])
    return f"saved progress for {lesson}"


queue = deque([
    {"id": "m1", "body": {"user": "asha", "lessonId": "pods-101"}},
    {"id": "m2", "body": {"user": "ravi", "lessonId": "helm-basics"}},
    {"id": "m1", "body": {"user": "asha", "lessonId": "pods-101"}},  # sent twice
    {"id": "m3", "body": {"user": "asha"}},                          # a poison message
])
dead_letter = []

while queue:
    msg = queue.popleft()
    msg["deliveryCount"] = msg.get("deliveryCount", 0) + 1
    try:
        print(msg["id"], "->", handle(msg))           # success: the runtime completes it
    except ValueError as err:                         # failure: the runtime abandons it
        if msg["deliveryCount"] >= MAX_DELIVERY_COUNT:
            msg["reason"] = f"MaxDeliveryCountExceeded ({err})"
            dead_letter.append(msg)
        else:
            queue.appendleft(msg)                     # back to the front of the queue

for msg in dead_letter:
    print("dead-lettered:", msg["id"], "after", msg["deliveryCount"], "deliveries:", msg["reason"])
```

Run `python progress.py`. Expected output:

```text
m1 -> saved progress for pods-101
m2 -> saved progress for helm-basics
m1 -> duplicate, skipped
dead-lettered: m3 after 10 deliveries: MaxDeliveryCountExceeded (missing lessonId)
```

The poison message was tried ten times. A message that can never succeed, such as one with a missing field, wastes all ten tries; real code can dead-letter it at once.

## Practice and self-review
1. Remove the `processed` check. What happens to Asha's progress, and would a counter of completed lessons be wrong?
2. `lesson_uploaded` fails because a downstream API is down for two days. What happens to those Event Grid events, and what should you configure?
3. Create a namespace and queue with `az servicebus namespace create --sku Standard` and `az servicebus queue create --max-delivery-count 5`. How does the simulation's output change with 5?
4. Choose a service: every page view for analytics; "issue a certificate" when a course is finished; "run a scan when a file is uploaded".

## References
- [Azure Functions hosting options](https://learn.microsoft.com/azure/azure-functions/functions-scale)
- [Service Bus trigger for Azure Functions](https://learn.microsoft.com/azure/azure-functions/functions-bindings-service-bus-trigger)
- [Service Bus dead-letter queues](https://learn.microsoft.com/azure/service-bus-messaging/service-bus-dead-letter-queues)
- [Event Grid delivery and retry](https://learn.microsoft.com/azure/event-grid/delivery-and-retry)
