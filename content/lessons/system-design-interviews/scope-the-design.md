**Baseline:** a 45 to 60 minute system design round, with a URL shortener as the running example for steps 1
to 4. **Who this is for:** engineers facing their first design interviews, and anyone who starts by drawing boxes.

## What interviewers check

Design prompts are vague on purpose: "Design a URL shortener." The first five to ten minutes show whether you:

- find out **who** uses the system and **which actions** matter most;
- separate **functional** requirements from **non-functional** ones, and rank them;
- say what is **out of scope**, so the next 40 minutes go on the hard parts;
- write down **assumptions** the interviewer can correct.

A candidate who draws a load balancer in the first minute is solving a problem nobody has defined yet.

## Functional and non-functional requirements

**Functional requirements** are what users can do: "create a short link", "be redirected", "see click counts".
Pick the **three or four** that define the product and say which one is the core.

**Non-functional requirements** are qualities, and each should be specific enough to change a decision:

| Quality | Vague | Useful |
|---|---|---|
| Latency | "Fast" | "Redirects in under 50 ms at the 99th percentile, as seen from the server" |
| Availability | "Highly available" | "Redirects keep working when one zone fails; link creation may pause" |
| Durability | "Don't lose data" | "A link, once created, is never lost or pointed elsewhere" |
| Consistency | "Consistent" | "A new link works within a second; click counts may lag a minute" |
| Security | "Secure" | "Block known malicious destinations; links can't be enumerated easily" |

You can't maximise all of them, so **rank** them. For a URL shortener: redirects must be fast and always on,
links must never change, and analytics can be approximate and late.

## A structure for the first ten minutes

1. **Users and core action.** "Who creates links, who clicks them, and which action is the hot path?"
2. **Functional scope.** Three or four features in, and a list of features out.
3. **Qualities, ranked.** The two or three that drive the design.
4. **Scale, roughly.** Ask for numbers, or propose them. Estimate only what changes a decision. Step 5 shows the
   arithmetic.
5. **Read back** a short summary and ask whether to adjust it.

## Weak and strong openings

**Weak:** "So we'll have clients, a load balancer, some app servers, a Redis cache and Cassandra…"

**Strong** (an example of what you'd say):

"Before I draw anything, let me check the scope. Users create a short link for a long URL, and anyone with the
link is redirected. I'll treat the **redirect** as the core path. I'd include custom aliases and expiry, plus a
simple click count. I'll leave out accounts beyond an API key, editing a link's destination, and a full
analytics dashboard. Is that the right focus?

For qualities: redirects should be fast and keep working through a zone failure, because a broken link is visible
to everyone who clicks it. Creating links can tolerate a short outage. A link must never point somewhere else once
created. Click counts can be a minute behind.

On scale, I'll assume 100 million new links a month and around 100 redirects per link created, so reads outnumber
writes by about 100 to 1. That ratio is the number that shapes the design. Does that match what you had in mind?"

The interviewer now knows what you'll optimise and what you won't, and can steer you early.

## Write it down

Keep a small requirements block in the shared document or the corner of the whiteboard, and refer back to it:

```text
In:   create link (optional alias, optional expiry), redirect, click count
Out:  editing destinations, accounts, dashboards
Core: redirect. Fast (p99 < 50 ms server-side), survives a zone failure
Must: a link never changes destination; aliases are unique
May:  click counts lag by about a minute
Load: ~100M links a month, ~100 reads per write
```

Later, when you choose a store or a cache, point at a line in this block. That is how a design stays connected to
its requirements.

## Traps

- **Drawing boxes first**, then having to justify them backwards.
- **Listing every quality as top priority.** If everything matters, nothing guides a trade-off.
- **Inventing precise numbers** without saying they are assumptions.
- **Gold-plating the scope** with features no one asked for, which leaves no time for depth.
- **Not asking at all.** Some interviewers wait to see whether you will.

## Practise it

**Practice:** Scope a "pastebin" service (users paste text and share a link to it) in five minutes, without
drawing. Write three functional requirements, two out-of-scope items, three non-functional requirements in the
"useful" style from the table, ranked, and one scale assumption that changes a decision. Read it back aloud as you
would to an interviewer.

## References
- [Service level objectives (Google SRE book)](https://sre.google/sre-book/service-level-objectives/)
- [Reliability pillar (AWS Well-Architected Framework)](https://docs.aws.amazon.com/wellarchitected/latest/reliability-pillar/welcome.html)
