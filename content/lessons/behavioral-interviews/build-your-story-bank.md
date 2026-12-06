**Baseline:** a 30 to 60 minute behavioural round, which most hiring loops include. **Who this is for:**
engineers at any level who want answers that are specific, honest and easy to follow.

## What interviewers check

A behavioural question starts with "Tell me about a time…". It rests on one idea: how you acted in a real,
similar situation is better evidence than how you say you would act. In a structured interview, each question
targets a competency, and your answer is rated against it.

| Competency | Typical question | What a strong story shows |
|---|---|---|
| Ownership | "Tell me about something you improved without being asked." | You saw a problem, acted and finished |
| Collaboration | "Tell me about a disagreement with a colleague." | You understood the other view and found a way forward |
| Ambiguity | "Tell me about a time the requirements were unclear." | You turned uncertainty into a plan |
| Learning | "Tell me about a mistake you made." | Real ownership and a lasting change |
| Influence | "How did you persuade people you had no authority over?" | Evidence and listening, not pressure |

## Build the bank

Prepare **six to eight real stories**, and tag each one with two or three competencies. One good story can
answer several questions. Pick stories that are recent, where you made a real decision and where you can describe
the result. Include at least one success, one setback, one disagreement and one unclear problem.

Keep each story as bullet notes, not a script. A memorised script sounds flat and breaks when the interviewer
interrupts with a follow-up.

## STAR, and where the time goes

**STAR** is a memory aid that keeps a story in order. The shares of time below are the rough guide MIT's career
office gives:

- **Situation** (about 20%): only the context the listener needs. One or two sentences.
- **Task** (about 10%): your responsibility or goal.
- **Action** (about 60%): what **you** did, the options you weighed and why you chose one. This is the evidence.
- **Result** (about 10%): the outcome with a number or a clear before-and-after, plus what you learned.

Aim for about two minutes, then stop. Say "I" for your own actions and "we" for the team's outcome. If you can't
share a figure, describe the change instead: "releases went from monthly to weekly".

## Weak and strong answers

**Question:** "Tell me about something you improved without being asked."

**Weak:** "Our builds were slow, so we moved to a new CI setup and they got much faster. The team was happy."

**Strong** (an example with an invented scenario):

- **S:** "I was a backend engineer in a team of six. Our CI pipeline took about 40 minutes, so people batched
  changes into big pull requests to avoid waiting."
- **T:** "Nobody owned build speed. I set myself a goal: under 15 minutes, without dropping any tests."
- **A:** "First I measured. Two weeks of pipeline timings showed integration tests took 28 of the 40 minutes,
  because every test class started its own database container. I proposed one shared container per run, with a
  fresh schema per test class. A teammate worried that tests would leak data into each other, so I added a check
  that failed the build if a test left rows behind. We trialled it on a branch for a week before switching. I
  also split the tests into four parallel jobs."
- **R:** "The median pipeline time fell from 40 to 12 minutes, with no new flaky tests the next month, and pull
  requests got smaller. Next time I'd share the timing data on day one. The numbers persuaded people faster
  than my proposal did."

The strong answer names a measurement, a trade-off, a concern from someone else and a result you could check.

## Prepare for follow-ups

Good interviewers dig into one part of the story. For each story, note answers to:

- "What did **you** do, as opposed to the team?"
- "What else did you consider, and why not that?"
- "How did you know it worked?"
- "What would you do differently?"

## Traps

- **Answering hypothetically** ("I would…") when the question asks for a time you did something.
- **"We" all the way through**, so the interviewer can't find your contribution.
- **A long Situation** that leaves no time for the Action.
- **Inflated numbers.** Follow-ups expose them. "Roughly a third faster" is fine if that is what you know.
- **Confidential details.** Describe the problem, not the client or the internal system names.
- **One story for everything.** Interviewers notice, and it suggests a narrow range of experience.

## Practise it

**Practice:** Make a table with six rows: story, competencies, your key action, result. Tell one story aloud in
two minutes and record it. Check that the Action takes more than half the time. Then write three likely follow-up
questions for that story and answer each in two sentences.

## References
- [The STAR method (National Careers Service)](https://nationalcareers.service.gov.uk/careers-advice/interview-advice/the-star-method)
- [Using the STAR method for behavioral interviews (MIT CAPD)](https://capd.mit.edu/resources/the-star-method-for-behavioral-interviews/)
- [Interviewing (Harvard FAS Mignone Center for Career Success)](https://careerservices.fas.harvard.edu/resources/interviewing/)
