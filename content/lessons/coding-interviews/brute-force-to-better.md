## From brute force to better

A correct baseline gives you something to reason about. Describe it first, estimate its time and space cost, then use the constraints to decide whether it is sufficient.

Look for repeated work: repeated membership checks may suggest a set; repeated range queries may suggest prefix sums; revisiting subproblems may suggest memoisation. Explain the trade-off rather than naming a data structure without a reason.

Before changing the code, state what the new approach improves and what extra memory it uses. If the baseline already meets the stated limits, say so and focus on correctness.

## Practise it

**Practice:** Solve one array problem twice: first with a straightforward approach, then identify the repeated work you can remove.
