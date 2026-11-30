## Goal
Build an accessible interface and manage asynchronous data without losing user feedback.

## Study guide
Use semantic HTML and responsive CSS before adding framework abstractions. Flexbox can arrange navigation items, but keyboard access, labels, and narrow-screen behavior still need deliberate checks.

Understand event bubbling before implementing delegation. Asynchronous requests can fail, arrive out of order, or finish after the user leaves a view. Define loading and error behavior and avoid overwriting newer state with an older response.

TypeScript describes expected shapes at development time; external data still needs runtime validation. Choose one frontend framework for the capstone. With React, keep state transitions explicit and clean up subscriptions and other long-lived effects.

## Practice
Build a responsive navigation bar, a labeled password-visibility control, and a contact form with format feedback. Add a task list fetched from the Java API. Preserve form values when submission fails.

## Self-review
Use the interface by keyboard and at a narrow viewport. Test invalid server data, failed requests, and repeated interactions. Explain the difference between a TypeScript type and runtime input validation.