**Baseline:** a 45 to 60 minute system design round. **Prerequisites:** steps 1 to 3: requirements, API and
data, bottlenecks and failures.

## What interviewers check

Two candidates can draw the same diagram and get opposite results. The difference is how they **reason and
communicate**. Interviewers check that you:

- **drive** the session: a visible plan, steady progress and time kept for depth;
- justify each choice with a **requirement**, an **alternative** and a **cost**;
- **invite steering**, and adapt when the interviewer pushes back;
- go deep on the **riskiest** part instead of touring every technology you know.

At senior levels this is often the main signal. The design matters less than whether colleagues could follow,
challenge and trust your decisions.

## A plan you can say in one breath

At the start, say how you'll spend the time, and check it:

"I'll spend about five minutes on requirements, five on rough numbers, ten on the API, data and a first design,
then go deep on one or two risky parts, and finish with bottlenecks and trade-offs. Does that work, or is there an
area you'd like me to focus on?"

Then **signpost** each transition: "Requirements are settled. Moving to the data model." A clear structure lets the
interviewer follow you, and makes it easy for them to redirect you early.

## A structure for every decision

Use four moves: **requirement → options → trade-off → decision**.

1. **Requirement:** which line of your requirements block forces a choice?
2. **Options:** two realistic ones, not a straw man.
3. **Trade-off:** what each gains and costs, for **this** system.
4. **Decision:** pick one, say what would change your mind, and move on.

**Example** (the redirect status code from step 2):

"Requirement: we count clicks, and a deleted link must stop working. Options: `301`, which browsers may cache, or
`302`, which sends every click to us. A `301` cuts our load, but cached redirects skip our counter and can outlive a
deletion. A `302` costs a request per click, which our caching plan can handle. I'll use `302`. If analytics were
dropped and load was the main concern, I'd revisit `301`."

## Weak and strong answers

**Question:** "Why PostgreSQL rather than a key-value store?"

**Weak:** "PostgreSQL is reliable and I've used it a lot." Or: "NoSQL scales better, so let's switch."

**Strong:** "The redirect is a single-key lookup, which both handle well. The deciding factors are elsewhere:
create needs a uniqueness check on the code, 'list my links' needs a secondary index, and our size, roughly a
billion small rows a year, fits a primary with replicas for some time. So PostgreSQL keeps the design simpler. If
we outgrew one primary for writes, a key-value store partitioned by code would suit the redirect path. I'd move
'list my links' to a separate index fed asynchronously, and accept that a new link might take a moment to appear
there."

The strong answer ties the choice to the requirements, credits the alternative and states when it would switch.

## Handling pushback and "I don't know"

- **Pushback is often a probe, not a correction.** "What if the cache goes down?" invites you to show a failure
  mode. Answer it. Don't abandon the design.
- **If the interviewer is right, say so** and adjust: "Good point. That breaks read-your-writes. I'll read new
  links from the primary."
- **If you don't know a technology,** reason from what it must do: "I haven't run that store, but if it's
  leaderless with quorum reads, I'd expect stale reads unless we read at quorum."
- **Write decisions down** in a small "decisions" list beside the diagram, so you can summarise at the end.

## Close with a summary

Keep the last three minutes for a summary: the core design in two sentences, the two most important trade-offs,
the next bottleneck, and what you'd do with more time. It shows you can hand over a decision, not just draw one.

## Traps

- **Monologue.** Ten minutes without a check-in leaves the interviewer unable to steer.
- **Buzzword tours:** naming Kafka, Redis and Kubernetes with no requirement behind them.
- **No decision.** "It depends" is a start, not an answer. Say what it depends on, then choose.
- **Defending a choice after it's been shown wrong.** Updating calmly is a strong signal.
- **Running out of time** before any deep dive or summary.

## Practise it

**Practice:** With a partner, run a 30-minute URL-shortener design using the plan above. Ask them to challenge two
decisions. For each challenge, answer with requirement, options, trade-off and decision. Finish with a two-minute
summary. Afterwards, list the decisions you made and check that each one points to a requirement.

## References
- [Architectural decision records](https://adr.github.io/)
- [Reliability pillar (AWS Well-Architected Framework)](https://docs.aws.amazon.com/wellarchitected/latest/reliability-pillar/welcome.html)
