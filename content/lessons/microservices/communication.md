## How services talk

| Style | Tech | Use when |
|---|---|---|
| Sync request/response | REST, gRPC | caller needs the answer now |
| Async events | Kafka, RabbitMQ, SNS/SQS | notify others something happened |
| Async commands | queues | hand off work to be done later |

## Rules of thumb

Rules of thumb:

- Avoid long synchronous chains (A > B > C > D); availability multiplies down
- Publish **events** about facts (`LessonCompleted`) rather than calling every interested service
- Use an **API gateway** for external clients (routing, auth, rate limiting); see NGINX or Kong as a gateway, and a Kubernetes Ingress
- Define contracts with OpenAPI or Protobuf and version them