**Baseline:** concepts only; no version-specific commands.

Going live is the start of operating the solution. Many engagements fail at handoff, not at launch: the FDE stays attached, ownership stays unclear, and the customer cannot run what was built. Plan the handoff from the first week.

## Split the work clearly

A common pattern separates two roles:

- **The implementation lead** owns the project plan, milestones, dependencies, training, and go-live coordination
- **The FDE** owns field technical problem-solving, workflow fit, prototype validation, and the blockers only an engineer can clear

This split stops the FDE from becoming the project manager by default. It also means the project does not stall when the FDE is in a technical debugging session.

## Define exit criteria before go-live

Decide what "handed off" means in writing. A reasonable set:

- The first workflow is live, or ready to go live, on real data
- The customer owner has accepted ownership, by name
- Support paths are documented, including response times and escalation
- The runbook, evaluation set, and list of known limitations are in the customer's hands
- The customer's operators have run the exception path without you

When these are met, the FDE hands back to implementation or customer success.

## Document the repeatable pattern

Once a deployment pattern works, write it down before moving on. Note the integration steps, the configuration choices, the common failure modes, and the questions that predicted success. Then move the repeatable parts to implementation or the customer's technical team. Staying attached after the work is repeatable creates dependence on one engineer.

## Monitor outcomes, not only uptime

Alongside technical health checks, track the measures from discovery: match rate, escalation share, time per case. Set alerts when they drift from the baseline. A service can be healthy and still failing its job.

## Run a structured handover

- Walk the customer's operators through the review queue and the exception paths
- Hand over integration notes, including each customer system's quirks
- Confirm in writing who owns each component
- Rehearse one failure scenario together and agree the response

## Feed the product

After go-live, review every customization. Each should end in one of three places: removed, kept as explicit configuration with an owner, or turned into a product request with evidence. Repeated requests from several customers are the strongest signal the product team will get.

## Watch for rescue becoming routine

If the FDE team keeps rescuing troubled deployments, the cause is usually upstream: the product, the sales process, the implementation plan, or support. A rescue should lead to a root-cause fix, not to a habit.

## Further reading

- [Google SRE book: reliable product launches at scale (launch checklists)](https://sre.google/sre-book/reliable-product-launches/)
- [Google SRE book: the evolving SRE engagement model (production readiness reviews)](https://sre.google/sre-book/evolving-sre-engagement-model/)