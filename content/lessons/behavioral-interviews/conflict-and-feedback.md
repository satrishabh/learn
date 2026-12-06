**Baseline:** a behavioural round, using the STAR stories from the lesson "Build a story bank with STAR". **Who this is for:** engineers who
want conflict and feedback answers that sound mature rather than defensive.

## What interviewers check

Two question families land here:

- **Disagreement:** "Tell me about a time you disagreed with a colleague or a manager."
- **Feedback:** "Tell me about some critical feedback you received", or "…a time you gave difficult feedback".

The interviewer is not looking for a story where you were right. They want to see that you:

- separate the **problem** from the **person**, and describe the other view fairly;
- use **evidence**, questions or a small experiment rather than rank or volume;
- reach a **decision** and commit to it, even when it wasn't yours;
- **change** something after hearing feedback, and check that the change worked.

## A structure for disagreement stories

Use STAR, with four beats inside the Action:

1. **Shared goal.** What did you both want? This shows the conflict was about the route, not the destination.
2. **The other view, at its strongest.** Explain their concern as they would put it.
3. **How you resolved it.** Data, a prototype, a time-boxed trial, or asking someone to decide.
4. **The outcome and the relationship.** Was the decision right? How do you work together now?

Pick a disagreement about something that mattered, such as a design, a release or a priority. Avoid stories about
personality clashes, and never name or criticise the person.

## A model answer

**Question:** "Tell me about a time you disagreed with a technical decision."

**Example answer** (invented scenario):

- **S:** "Our team was renaming a column used by three services. Our tech lead wanted one migration that renamed it
  and deployed all three services together during a quiet hour."
- **T:** "I owned one of the services and was worried about the rollout. I needed to raise it without blocking a
  date we'd promised."
- **A:** "We both wanted the change out with no downtime. His concern was that a multi-step change would drag on
  for weeks and leave dead columns behind. Mine was that if any one deploy failed, the others would be on a schema
  they couldn't read. Instead of arguing in the meeting, I wrote a one-page comparison. I also ran the single-step
  plan in staging with one service deliberately rolled back, and that service failed every request. I proposed
  expand and contract: add the new column, write to both and backfill, switch the reads, then drop the old one. To meet his
  concern, I put the clean-up step in the same ticket with a date."
- **R:** "He agreed after seeing the staging failure. We shipped with no errors, and the clean-up landed two weeks
  later as planned. He now asks for a rollback test on schema changes, and so do I."

## Feedback stories

For feedback **you received**, show the full loop: what you heard, how you reacted at first (honesty helps), what
you changed and how you checked. For example: "A reviewer said my design documents were hard to review. I started
putting the decision and the options in the first half page, and asked the same reviewer a month later whether it
helped."

For feedback **you gave**, show care and specifics: private, prompt, about the work and its effect, with a
suggestion, and a follow-up afterwards.

## Weak and strong signals

| Weak | Strong |
|---|---|
| "I explained why I was right, and eventually they agreed." | "I tested both options, and the data changed one of our minds." |
| "My manager was difficult." | "My manager was optimising for the deadline. I was worried about on-call load." |
| "I've never really had a conflict." | A real, moderate disagreement, told calmly |
| "I took the feedback on board." | "I changed X, and here is how I checked it helped." |

## Traps

- **The hero story.** If you were right and everyone else was wrong, the interviewer hears that you are hard to
  work with.
- **Saying you have never had a disagreement.** It sounds either unaware or untrue.
- **No resolution.** A story that ends with "and we never agreed" needs a learning point to rescue it.
- **Confidential or personal details.** Keep names, health issues and HR processes out of it.
- **Defensiveness about feedback.** Explaining why the feedback was unfair undoes the whole answer.

## Practise it

**Practice:** Prepare two stories: one disagreement and one piece of feedback you received and acted on. For the
disagreement, write the other person's view in one sentence they would agree with. For the feedback, write the
evidence that your change helped. Tell each aloud in under two and a half minutes.

## References
- [The STAR method (National Careers Service)](https://nationalcareers.service.gov.uk/careers-advice/interview-advice/the-star-method)
- [Interviewing (Harvard FAS Mignone Center for Career Success)](https://careerservices.fas.harvard.edu/resources/interviewing/)
