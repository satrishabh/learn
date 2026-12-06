**Baseline:** concepts only; no version-specific commands.

A prototype answers one question: does this approach work on this customer's real data? It is meant to be looked at, tested, and often thrown away. Treating it as production code too early wastes time and hides the decisions you still need to make.

## Use real data as early as the policies allow

Synthetic data hides what matters: missing fields, inconsistent formats, duplicate records, and edge cases nobody documented. Get a representative sample as early as the customer's rules permit, and keep it inside the customer's environment if the agreement requires it.

## Build the thinnest end-to-end path

Connect input to output before you perfect any one step. A rough pipeline that handles most common cases end to end teaches more than a perfect parser that never reaches a user. Once the path works, improve the step that fails most often.

## Show a working version every few days

A working screen or a real sample output gets better feedback than a slide. Demo the rough version, record what the operator said, and note which requests they actually needed versus which they asked for in the abstract.

## Build an evaluation harness early

Before the prototype grows, write down the cases it must get right. Collect real examples with known correct outcomes, including the hard ones, and run the prototype against them every time it changes. The harness is what lets you change things without guessing whether you broke something. The lesson "Evaluate AI solutions before customers rely on them" covers this in depth.

## Mark what is disposable

Label prototype code clearly. Keep the parts that encode knowledge about the problem, such as matching rules, exception categories, and the definition of a good outcome. Rewrite the parts that were only scaffolding.

## Decide when to harden

Move toward production when all of these hold:

- The success measure and its baseline are agreed
- The common cases work on real data
- The failure modes you still need to handle are named
- Someone other than you could run it from your documentation

If one of these is missing, keep iterating. A prototype that works for one person is not a deployment.

## What hardening adds

- **Tests** for the business rules, using real examples from discovery as fixtures
- **Configuration** for anything that differs between customers, instead of code branches
- **Structured logs** that record decisions and failures without storing sensitive fields
- **Safe failure** that routes uncertain cases to a person instead of guessing
- **A rollback path** that returns the customer to the old process within minutes

Do not skip the rollback path. It is often the reason a customer agrees to try the next change.

## Further reading

- [Scaler: the forward deployed engineer playbook](https://www.scaler.com/topics/the-forward-deployed-engineer-playbook/)
- [Rocketlane: the FDE blueprint for professional services leaders](https://www.rocketlane.com/blogs/fde-blueprint)