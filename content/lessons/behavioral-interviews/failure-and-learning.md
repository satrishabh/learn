**Baseline:** a behavioural round, using the STAR stories from the lesson "Build a story bank with STAR". **Who this is for:** engineers who
dread "Tell me about a time you failed" and want an answer that builds trust.

## What interviewers check

"Tell me about a mistake", "…a project that didn't go to plan" and "…a time you missed a deadline" all test the
same things:

- **Ownership:** you describe your own part plainly, without hiding behind the team or the circumstances.
- **Judgement:** the mistake was a reasonable one to make, and you can see now what the warning signs were.
- **Learning that lasted:** something in how you work changed, and you can show it happened again later.
- **Proportion:** you neither shrug it off nor dramatise it.

Teams that run blameless postmortems want people who can talk about failure calmly and focus on fixing systems.
Your answer is a small sample of that.

## Choosing the story

Pick a **real** setback with **real** consequences where **you** had meaningful responsibility. Good candidates are
a missed deadline you could have flagged sooner, a release that caused an incident, a design you had to rework, or
a stakeholder you didn't keep informed.

Avoid three kinds of story:

- **The disguised strength:** "I work too hard." Interviewers have heard it many times, and it dodges the question.
- **Someone else's failure:** if the story is about a colleague's mistake, it answers a different question.
- **A career-ending disaster:** choose something bounded that you could recover from.

## A structure: STAR with a reflection

Spend less time on the failure and more on the response and the change:

1. **Situation and expectation.** What was supposed to happen?
2. **What went wrong, and your part.** One or two plain sentences, in the first person.
3. **What you did next.** How you limited the damage and who you told.
4. **What changed.** The habit, check or process you adopted, and evidence it stuck.

## A model answer

**Question:** "Tell me about a time something you shipped went wrong."

**Example answer** (invented scenario):

- **S:** "I was adding a discount-code feature to our checkout service, due before a seasonal sale."
- **T:** "I owned the change from design to release."
- **A:** "I tested it well with single codes but didn't test two codes applied to one basket. In production that
  path doubled some discounts. Support flagged it about two hours after release. I confirmed it in the logs,
  turned the feature off with its feature flag, and posted the impact in the incident channel: about 40 orders
  affected. Then I worked with finance on how to handle those orders. I wrote the postmortem, and I said plainly
  that I hadn't tested combinations and had skipped the staged rollout to save a day."
- **R:** "The fix shipped the next morning behind the same flag, released to 5% of traffic first. Since then I
  write a short list of edge cases into every pull request description, and the team added combination tests to
  our checklist. The next pricing change I shipped went out in stages with no incidents. The biggest lesson was
  that skipping the staged rollout saved one day and cost us three."

Notice the order: impact, mitigation and communication come before the explanation, and the learning is a
concrete practice, not "I learned to be more careful".

## Weak and strong signals

| Weak | Strong |
|---|---|
| "The requirements kept changing, so we were late." | "I saw the scope growing and didn't reset the date with the product owner until the last week." |
| "I learned to be more careful." | "I now add an edge-case list to every pull request, and here is when it caught a bug." |
| "It wasn't a big deal." | "About 40 orders were affected. Here's how we put them right." |

## Traps

- **Blaming people.** Even when others contributed, talk about your part and the system's gaps.
- **No consequence.** A failure with no impact sounds like you avoided the question.
- **No change.** If nothing changed afterwards, the interviewer will expect it to happen again.
- **Over-sharing.** Keep it professional. Don't reveal confidential numbers or name customers.
- **Being unready for "What would you do differently?"** It is the most common follow-up. Have a specific answer.

## Practise it

**Practice:** Write a two-minute failure story using the four steps above. Underline the sentence that says what
you changed, and add one later example showing the change worked. Then answer aloud: "What were the warning signs
you missed?"

## References
- [Postmortem culture: learning from failure (Google SRE book)](https://sre.google/sre-book/postmortem-culture/)
- [The STAR method (National Careers Service)](https://nationalcareers.service.gov.uk/careers-advice/interview-advice/the-star-method)
- [Interviewing (Harvard FAS Mignone Center for Career Success)](https://careerservices.fas.harvard.edu/resources/interviewing/)
