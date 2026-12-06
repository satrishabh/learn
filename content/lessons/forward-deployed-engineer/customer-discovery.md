**Baseline:** concepts only; no version-specific commands.

The first version of a customer problem is often not the real one. Discovery is the work of finding the problem worth solving, proving you can access what it needs, and agreeing on how success will be measured. When a deployment fails, the cause is often a weak discovery rather than a weak build.

## Start with the workflow, not the wish

Ask the people who do the work to walk you through the last time they did it, step by step. Capture the inputs, the handoffs, the approvals, the spreadsheets nobody mentions, and the places where things go wrong. Draw the workflow map yourself. Customers correct a drawing faster than they describe a process.

Useful questions:

- What triggers this work, and how often does it happen?
- What do you do when the input is missing, late, or wrong?
- Who do you ask when you are stuck, and how long does that take?
- What would make you stop using the new process within a month?

## Interview the people with the constraints

The person who asked for the project is often not the person who will live with it. Speak to the operator who does the daily work, the approver who signs off, the person who handles exceptions, and the owner of the data. Their constraints usually decide the difference between a demo and a deployment.

## Write a value hypothesis

Before building, state the change you expect in one sentence: "If we automate matching of shipment exceptions, the team clears backlog in two days instead of six, saving about 40 hours a week, and the exceptions team lead owns that result." A value hypothesis forces you to name the metric, the baseline, the expected change, and the owner of the result. It also tells you quickly if the project is not worth doing.

Record the current value of the metric before any change. A baseline taken during an unusually quiet or busy period will mislead you later.

## Separate must-haves from later

- **Must-have**: the workflow cannot run without it
- **Should-have**: it saves real time but has a workaround
- **Later**: interesting, but not tied to the success measure

Write the scope down and confirm it in writing. Every later change request should be classified as a product gap, a reusable pattern, a customer-specific extension, services work, or out of scope. That classification keeps one enthusiastic customer from consuming the whole team.

## Check feasibility before the timeline

Confirm three things before you commit to a date:

- **Access**: you can reach the data and systems, in a sandbox if the customer requires it
- **Time**: the operators and the sponsor will give the time the project needs
- **Destination**: someone is ready to act on the output

A project that fails on access in week one is a cheap failure. The same failure in week six is expensive.

## Know when not to start

Do not start a proof of value without a named sponsor, agreed access, and a success measure written down. Without those, a successful prototype will still not get used.

## Further reading

- [Perspective AI: how forward deployed engineers run customer discovery](https://getperspective.ai/blog/how-forward-deployed-engineers-run-customer-discovery-2026)
- [FDE Academy: project lifecycle from discovery to deployment](https://fde.academy/blog/fde-project-lifecycle-from-discovery-to-deployment)