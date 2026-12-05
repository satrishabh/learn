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

## Interview questions

The numbers come from Python 3.15.2 simulations of the URL shortener from steps 1 to 4: 3,900 redirects a second
over a million links with Zipf-distributed popularity, and latencies drawn from assumed distributions. The
uniqueness answer was run on PostgreSQL 19 in PGlite 0.6.1. The status code rules are from RFC 9110.

**Q: "Why `302` and not `301`?" How do you answer precisely?**
By caching and by method. RFC 9110 makes `301` and `308` *heuristically cacheable*: a browser may reuse them without
asking again. `302` and `307` aren't, unless the response says so. On method: a client following a `307` must not change
the request method, while `301` and `302` let it change a `POST` to `GET`; the RFC names `308` as the permanent
code to use when that change is unwanted. For click counting and deletable links,
`302` (or `307`) keeps every click coming to you. If you did want caching, you could send `302` with an explicit
`Cache-Control: max-age`, which limits how long a stale redirect can live.

**Q: "What TTL would you put on the redirect cache?" Turn it into a trade-off.**
A longer TTL takes more load off the database but serves deleted or changed links for longer. In a 10-minute
simulation starting with an empty cache, a 1-second TTL gave a 43% hit rate (2,226 database reads a second), 10
seconds gave 59% (1,605), 60 seconds 71% (1,134) and 600 seconds 84% (628). Long TTLs come out low here, because the
run starts cold. Then decide: "60 seconds. Destinations never change, and a deleted link that keeps working for up
to a minute is acceptable. If we needed deletion to take effect instantly, I'd delete the cache entry along with the
link."

**Q: "Why not record the click synchronously, in the redirect?" Answer with numbers.**
It puts analytics on the core path. In a simulation, the redirect alone had a p50 of 4.5 ms and a p99 of 11.4 ms.
Adding a synchronous analytics call took them to 7.7 ms and 22.9 ms, which spends half of a 50 ms p99 budget on
something users don't need. Availability multiplies too: 99.9% × 99.5% is 99.4%. Since click counts may lag a minute,
emit an event and count asynchronously. Say what you give up: a crash can lose a few unsent events.

**Q: "Two users ask for the same custom alias at the same moment. How do you keep it unique?"**
Let the database enforce it, rather than checking and then inserting. With `code` as the primary key,
`INSERT ... ON CONFLICT (code) DO NOTHING RETURNING code` returned one row for the first request and zero rows for
the second, and the stored URL stayed the first one. A plain second insert failed with `duplicate key value violates
unique constraint "links_pkey"`. PGlite has one connection, so this shows the constraint, not the race. But it's
the constraint that closes the race, so a separate "check, then insert" isn't needed.

**Q: The interviewer asks: "What if the cache goes down?"**
It's a probe, so answer it with numbers. With a 60-second TTL, the database sees about 1,100 reads a second; with no
cache, it sees all 3,900, more than three times as many, and every cold key arrives at once after a restart. Say what
you'd do: size the database (or its replicas) to survive the full load for a while, coalesce concurrent misses for
the same key, and shed analytics before redirects. Then return to your plan.

**Q: How do you leave a record of the decisions, not just the diagram?**
Keep the short "decisions" list during the interview. In real work, write architecture decision records. Michael
Nygard's widely used format has a title, a status, the context, the decision and its consequences. The consequences
section is the trade-off sentence from this lesson ("we accept that a deleted link may work for up to 60 seconds").
It lets the next engineer see what would justify changing the decision.

## Practise it

**Practice:** With a partner, run a 30-minute URL-shortener design using the plan above. Ask them to challenge two
decisions. For each challenge, answer with requirement, options, trade-off and decision. Finish with a two-minute
summary. Afterwards, list the decisions you made and check that each one points to a requirement.

## References
- [Architectural decision records](https://adr.github.io/)
- [Reliability pillar (AWS Well-Architected Framework)](https://docs.aws.amazon.com/wellarchitected/latest/reliability-pillar/welcome.html)
- [RFC 9110: redirection status codes (301, 302, 307, 308)](https://www.rfc-editor.org/rfc/rfc9110#section-15.4)
- [Michael Nygard: documenting architecture decisions](https://www.cognitect.com/blog/2011/11/15/documenting-architecture-decisions)
