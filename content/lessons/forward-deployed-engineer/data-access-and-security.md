**Baseline:** concepts only; no version-specific commands.

FDEs often touch data they do not own, in systems they did not design, under rules they must follow exactly. Most production work runs through the customer's security review, network policy, and change process. Planning for those early is what makes a deployment possible at all.

## Start with the smallest access that works

Request read-only access to a sandbox or a copy of the data first. Ask for write access only when a specific step needs it, and only for the systems and tables that step touches. Record each grant with its purpose and the person who approved it.

## Know what counts as sensitive

- Find out which fields are personal, financial, health-related, or otherwise regulated before you load anything
- Remove or mask fields the task does not need
- Keep data in the customer's environment when their agreement requires it
- Never paste real records into tickets, chat threads, or public examples

If a sample must leave the environment, redact it first and check the redaction a second time.

## Write down integration contracts

For every integration, document the inputs and outputs: field names, types, units, time zones, and what "empty" means. Many integration failures are disagreements about these details. They are easy to test once they are written down.

## Secure the path, not only the endpoint

- Store credentials in the customer's secret manager, never in code or config files in the repository
- Give each automated process the least privilege that lets it do its job
- Log who or what triggered each action and what it changed
- Re-check the automation's permissions whenever its scope grows

## Prepare for the security review

Expect the customer's security team to review the design before go-live. Bring a short document with the data flows, what is stored and for how long, the access list, the failure modes, and who can turn the system off. A clear document shortens the review. A missing one stalls the project for weeks.

## Plan the network and change path early

Ask early how changes reach production in the customer's environment: which approvals they need, which windows they allow, and how rollbacks are handled. A solution that is ready on Friday but cannot pass change control until next quarter is not ready.

## Further reading

- [OWASP Authorization Cheat Sheet: least privilege and deny by default](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html)
- [OWASP Secrets Management Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Secrets_Management_Cheat_Sheet.html)