## Troubleshoot systematically

A good troubleshooting answer protects users first, then narrows the cause. Clarify the impact, scope, start time, and what changed. State what you would check before proposing a fix.

A practical sequence is:

1. Confirm the symptom using user-facing signals.
2. Compare healthy and affected instances, regions, or versions.
3. Check recent changes, dependencies, resource pressure, and relevant logs or traces.
4. Reduce impact with a reversible mitigation when possible.
5. Verify recovery and capture follow-up work.

Do not guess a root cause from one graph. Separate what the evidence shows from what you are still testing.

## Practise it

**Practice:** A deployment is followed by elevated API errors. Talk through the first five checks you would make and why.