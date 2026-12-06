**Baseline:** concepts only; the worked example runs on any Python 3.

An FDE project succeeds when the customer's measure moves and stays moved. Plan the measurement before the build, so the result is evidence rather than opinion.

## Set the baseline first

Record the current value of each success measure over a representative period. Note seasonality, staffing changes, and anything else that could move the number without your help. A baseline from an unusually quiet month will overstate your results.

## Choose a fair comparison

- **Before and after**: simple, but exposed to other changes happening at the same time
- **Parallel run**: the old and new process handle the same work, and the outcomes are compared
- **Staged rollout**: some teams switch first, and the rest act as a comparison group

Use the simplest design the customer will accept, and state its limits in the report.

## Build a value case

A basic return calculation uses four inputs:

- **Benefit**: the measured change, valued in money or in risk avoided
- **One-time cost**: engineering time, integration work, and the customer's own staff time
- **Ongoing cost**: infrastructure, licenses, monitoring, and model or data maintenance
- **Payback period**: one-time cost divided by monthly net benefit

Be conservative. Count only the change you can trace to the solution, and show a range instead of a single figure.

## Track the outcome in the customer's terms

The customer cares about the number they already report: cases closed, invoices corrected, days to first transaction. Use those measures rather than internal ones such as model accuracy alone. Model metrics support the story; the business metric tells it.

## Report what did not work

A report that lists only successes will not be trusted. Include the cases the solution handled badly, how often human review was needed, and what the team changed in response. Being open about the limits builds the trust a request to expand the project depends on.

## Decide what happens next

End each measurement cycle with a recommendation: expand, change the scope, or stop. Tie it to the numbers and name the person who makes the call. A measurement that does not change a decision was not worth the effort.

## Worked example
A finance team corrects invoices by hand. One team piloted the new tool in March while another kept the old
process: a staged rollout. Save as `value_case.py` and run it with `python value_case.py`:

```python
# A staged rollout: the pilot team uses the new invoice-correction tool from March; the comparison team keeps the
# old process. The measure is the customer's own: average minutes to correct one invoice.
before = {"pilot": 18.0, "comparison": 17.5}   # February
after = {"pilot": 11.0, "comparison": 16.0}    # April

INVOICES_PER_MONTH = 4_000
COST_PER_HOUR = 1_200            # INR, fully loaded cost of a finance analyst
ONE_TIME_COST = 1_500_000        # INR: engineering, integration and the customer's staff time
ONGOING_PER_MONTH = 60_000       # INR: infrastructure, licences, monitoring, maintenance


def monthly_benefit(minutes_saved):
    return minutes_saved * INVOICES_PER_MONTH / 60 * COST_PER_HOUR


naive = before["pilot"] - after["pilot"]                 # everything that changed for the pilot team
background = before["comparison"] - after["comparison"]  # what changed anyway: season, staffing, other projects
effect = naive - background                              # the change you can trace to the tool

print(f"before/after alone: {naive:.1f} min saved per invoice")
print(f"comparison team improved by {background:.1f} min without the tool")
print(f"effect of the tool: {effect:.1f} min per invoice")
print(f"before/after would overstate the benefit by {(naive / effect - 1) * 100:.0f}%")

# Show a range, not one figure: assume the effect is known to about one minute either way.
for label, minutes in (("low", effect - 1), ("central", effect), ("high", effect + 1)):
    net = monthly_benefit(minutes) - ONGOING_PER_MONTH
    print(f"{label:>7}: net benefit INR {net:,.0f}/month, payback {ONE_TIME_COST / net:.1f} months")
```

Expected output:

```text
before/after alone: 7.0 min saved per invoice
comparison team improved by 1.5 min without the tool
effect of the tool: 5.5 min per invoice
before/after would overstate the benefit by 27%
    low: net benefit INR 300,000/month, payback 5.0 months
central: net benefit INR 380,000/month, payback 3.9 months
   high: net benefit INR 460,000/month, payback 3.3 months
```

The comparison team got 1.5 minutes faster without the tool, perhaps because the quarter-end rush ended. A
before-and-after report would have claimed that too. Subtracting it (a difference-in-differences estimate) leaves
the change the tool can be credited with. The report then gives a payback of roughly 3 to 5 months, not "3.9", and
says what the range depends on.

## Practice and self-review
- The comparison team's process also changed in April: they got a new invoice template. What does that do to the
  estimate, and what would you do about it?
- Rewrite the value case for a tool that reduces errors rather than time: 2% of invoices were wrong before, 0.8%
  after, and each error costs INR 3,000 to fix. What baseline period would you insist on?
- Write the one-paragraph recommendation (expand, change scope or stop) for the customer's finance director, with
  the range and the one risk most likely to change it.

## Further reading

- [FDE Academy: forward deployed engineer playbook](https://fde.academy/blog/forward-deployed-engineer-playbook)