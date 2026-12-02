**Baseline:** Architecture concepts; the example runs on Node.js 24.
**Prerequisites:** You have built a web API with a database, in any language.

## What you will learn
You will learn what makes a service a microservice, what splitting a system gains and costs, and how to
decide where, and whether, to split.

## What a microservice is
A microservice is a small application that:
- is **deployed on its own**, without redeploying anything else;
- **owns its data**, so other services reach that data only through its API or its events;
- is built around one **business capability**, such as content, accounts or learner progress.

The opposite is a **monolith**: one deployable unit with one database. A monolith isn't a mistake. It's the
simplest thing that works, and many large products run on one.

## What you gain, and what you pay
| You gain | You pay |
|---|---|
| Teams deploy on their own schedule | Every call between services can be slow or fail |
| Each service scales on its own | No joins or transactions across services' data |
| A crash in one service needn't stop the others | Debugging needs distributed tracing and central logs |
| Each service can use the best-fitting stack | More pipelines, images, dashboards and on-call work |

Two points hide in that table. First, the gains on the left only appear if services really are independent.
Services that must be deployed together, or that share tables, are a **distributed monolith**: all the costs,
none of the gains. Second, fault isolation isn't free. It needs the timeouts and circuit breakers in
*Resilience patterns*. Without them, one slow service drags down everything that calls it.

Microservices mostly solve an **organisational** problem: many teams getting in each other's way in one
codebase. With one small team, the costs usually outweigh the gains.

## Where to split
- **Start with a modular monolith.** Keep one deployable, but give each module its own package, a public API
  and private internals, and check those rules in the build. Moving a well-bounded module out later is
  straightforward. Untangling a big ball of mud is not.
- **Split along business capabilities** (bounded contexts, in domain-driven design terms), not technical
  layers. A "database service" or a "validation service" couples everything to it.
- **Split when there's a reason:** a module needs to scale differently, deploy more often, use a different
  stack, or belongs to a separate team.
- **Move one route at a time.** The *strangler fig* pattern puts a router in front of the old system and
  moves routes to the new one gradually, with a quick way back.

This project shows both directions. content-service (Spring Boot), auth-service (NestJS) and
progress-service (Go) are separate services, each owning its own tables. The `core` application is a modular
monolith built with Spring Modulith. It is taking over `/api/progress` route by route, and an ingress setting
switches that route between the two.

## Worked example
A request that passes through a chain of synchronous calls is only up when every service in the chain is up.
Save as `chain.mjs`:

```javascript
// Each service is up 99.9% of the time and adds 15 ms to a request.
const availabilityEach = 0.999;
const latencyEachMs = 15;
const minutesPerMonth = 30 * 24 * 60;

for (const services of [1, 2, 3, 5, 8]) {
  const availability = availabilityEach ** services; // every service in the chain must be up
  const downMinutes = (1 - availability) * minutesPerMonth;
  console.log(
    `${services} in a chain: ${(availability * 100).toFixed(2)}% up, ` +
      `~${Math.round(downMinutes)} min down a month, ${services * latencyEachMs} ms added`,
  );
}
```

Run `node chain.mjs`. Expected output:

```text
1 in a chain: 99.90% up, ~43 min down a month, 15 ms added
2 in a chain: 99.80% up, ~86 min down a month, 30 ms added
3 in a chain: 99.70% up, ~129 min down a month, 45 ms added
5 in a chain: 99.50% up, ~216 min down a month, 75 ms added
8 in a chain: 99.20% up, ~344 min down a month, 120 ms added
```

Each extra synchronous hop adds downtime and latency, assuming failures are independent. Inside a monolith
those eight steps would be function calls. That's why *Sync vs async communication* tries to keep chains short.

## Practice and self-review
- Change `availabilityEach` to `0.9999`. How long can the chain get before it falls below 99.9%?
- A team of four runs eight services. List three costs from the table they pay every week.
- Two services always have to be released together. What does that tell you, and what would you change?
- Sketch module boundaries for an online course platform. Which module would you split out first, and what
  would justify it?

## References
- [Martin Fowler: Microservices](https://martinfowler.com/articles/microservices.html)
- [Martin Fowler: MonolithFirst](https://martinfowler.com/bliki/MonolithFirst.html)
- [Martin Fowler: Strangler Fig application](https://martinfowler.com/bliki/StranglerFigApplication.html)
- [Spring Modulith reference](https://docs.spring.io/spring-modulith/reference/)
