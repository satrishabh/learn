**Baseline:** HTML, CSS and JavaScript in current evergreen browsers; the worked example runs on Node.js 24,
whose `fetch` and `AbortController` follow the same web standards. **Prerequisites:** "Core Java: from source code
to a tested module", and basic JavaScript syntax.

## What you will learn
You will build the browser side of the full-stack track: accessible markup, a layout that works on a phone, event
handling, and loading data from the Java API without showing stale or invalid results.

## Semantic HTML gives you accessibility for free
Browsers, screen readers and keyboards understand **semantic** elements: `<nav>`, `<main>`, `<button>`, `<label>`,
`<ul>`. A `<button>` can be focused with Tab and pressed with Enter or Space. A `<div onclick>` can do neither, so
keyboard and screen-reader users can't use it. Start with the right element, and add ARIA attributes only for
what HTML cannot express.

```html
<form id="signup">
  <label for="email">Email</label>
  <input id="email" name="email" type="email" autocomplete="email" required aria-describedby="email-error">
  <p id="email-error" hidden></p>

  <label for="password">Password</label>
  <input id="password" name="password" type="password" autocomplete="new-password" required>
  <button type="button" id="show-password" aria-pressed="false" aria-controls="password">Show password</button>

  <button type="submit">Create account</button>
</form>
```

- `<label for>` names the field for screen readers, and clicking the label focuses the field.
- `aria-describedby` makes the screen reader read the error text with the field.
- A `<button>` inside a form defaults to `type="submit"`. The password toggle needs `type="button"`, or each click
  submits the form. Its script swaps the input's `type` between `password` and `text`, and sets `aria-pressed` to
  match.
- When the server rejects a submission, keep what the user typed, and move focus to the first error.

## Layout that survives a narrow screen
Use **flexbox** for one row or column, such as navigation links, and **grid** for two dimensions, such as a
dashboard. Include `<meta name="viewport" content="width=device-width, initial-scale=1">`, or phones render a
zoomed-out desktop page. Write the narrow layout first and add wider layouts with media queries:

```css
.site-nav ul { display: flex; flex-direction: column; gap: 0.5rem; list-style: none; padding: 0; }
@media (min-width: 40rem) {
  .site-nav ul { flex-direction: row; gap: 1.5rem; }
}
:focus-visible { outline: 3px solid currentColor; outline-offset: 2px; }
```

Never remove the focus outline without a replacement. Check every page at 320 CSS pixels wide, and use it with the
keyboard alone.

## Events bubble, so delegate
A click on a button inside a list item fires on the button and then **bubbles** up through each ancestor. So one
listener on the list can handle every row, including rows added later. This is **event delegation**:

```javascript
document.querySelector('#tasks').addEventListener('click', (event) => {
  const button = event.target.closest('button[data-action="done"]');
  if (!button) return; // the click was somewhere else in the list
  markDone(Number(button.closest('li').dataset.id));
});
```

`event.target` is the innermost element clicked, which may be an icon inside the button. `closest` walks up to the
element you care about.

## Loading data: states, races and validation
Every request has at least four outcomes for the user: **loading**, **success**, **empty** and **error**. Design
all four, because "nothing happens" is the worst one.

**Races.** Responses can arrive out of order. If the user types "a" and then "ab", a slow "a" response may arrive
last and overwrite the correct results. Cancel the old request with an `AbortController`, and only let the newest
request update the view.

**Validation.** TypeScript checks types while you write code, and the types are erased before the code runs. A
`Task[]` type doesn't stop the API from sending `"id": "3"` or `null`. Check the shape of external data at run time,
by hand or with a schema library such as zod.

**Frameworks.** Learn these basics before choosing a framework, and pick one for the capstone. In React, keep
state transitions explicit. Start a request in `useEffect` and return a cleanup function that aborts it. React
runs the cleanup before the effect runs again, and when the component unmounts.

## Worked example
Save as `task-search.mjs` and run `node task-search.mjs`. A small local server stands in for the Java task API.
The user types "a" and then "ab", and the response for "a" is the slower one.

```javascript
import { createServer } from 'node:http';

// A stand-in for the Java task API. The search for "a" is slow, "ab" is fast.
const results = {
  a: [{ id: 1, title: 'Add login page', done: false }, { id: 2, title: 'Archive old tasks', done: true }],
  ab: [{ id: 2, title: 'Archive old tasks', done: true }],
  none: [],
  bad: [{ id: '3', title: null }],
};
const api = createServer((req, res) => {
  const q = new URL(req.url, 'http://localhost').searchParams.get('q');
  setTimeout(() => {
    res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify(results[q] ?? []));
  }, q === 'a' ? 300 : 50);
});

// Runtime validation: a TypeScript type would not check any of this.
function parseTasks(data) {
  if (!Array.isArray(data)) throw new TypeError('expected an array of tasks');
  return data.map((t, i) => {
    if (!Number.isInteger(t?.id) || typeof t.title !== 'string' || typeof t.done !== 'boolean') {
      throw new TypeError(`task ${i} has the wrong shape`);
    }
    return { id: t.id, title: t.title, done: t.done };
  });
}

// Search as the user types. Only the newest request may update the view.
function createTaskSearch(baseUrl, render) {
  let latest; // AbortController of the newest request
  return async function search(q) {
    latest?.abort(); // cancel the older request: saves work and bandwidth
    const controller = new AbortController();
    latest = controller;
    render({ status: 'loading', q });
    try {
      const res = await fetch(`${baseUrl}/api/tasks?q=${encodeURIComponent(q)}`, { signal: controller.signal });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const tasks = parseTasks(await res.json());
      if (controller !== latest) return; // a newer search started meanwhile
      render(tasks.length ? { status: 'success', q, tasks } : { status: 'empty', q });
    } catch (err) {
      if (err.name === 'AbortError') return; // replaced by a newer search: not an error
      render({ status: 'error', q, message: err.message });
    }
  };
}

// In a browser, render would update the DOM. Here it prints the state.
function render(state) {
  const detail = state.tasks?.map((t) => t.title).join(', ') ?? state.message ?? '';
  console.log(`${state.status.padEnd(7)} q=${state.q.padEnd(4)} ${detail}`.trimEnd());
}

api.listen(0, async () => {
  const search = createTaskSearch(`http://127.0.0.1:${api.address().port}`, render);
  await Promise.all([search('a'), search('ab')]); // the user types "a", then "b"
  await search('none');
  await search('bad');
  api.close();
});
```

Expected output:

```text
loading q=a
loading q=ab
success q=ab   Archive old tasks
loading q=none
empty   q=none
loading q=bad
error   q=bad  task 0 has the wrong shape
```

The search for "a" was aborted, so its slow response never reached `render`. The empty list got its own state,
and the malformed data became a clear error instead of a broken page.

## Practice and self-review
- Delete `latest?.abort();` and the `controller !== latest` check. Which line now appears after the `ab` result,
  and why is it wrong for the user?
- Change the `bad` data to `{ "tasks": [] }`. Which message appears?
- Build the sign-up form above with its password toggle. Use it with the keyboard alone, and with a screen reader
  if you have one.
- Make the navigation bar from the CSS above, and check it at 320 pixels wide in your browser's device mode.
- Explain to a Java colleague why a TypeScript interface does not replace runtime validation.

## References
- [MDN: HTML elements reference](https://developer.mozilla.org/en-US/docs/Web/HTML/Element)
- [MDN: Event bubbling](https://developer.mozilla.org/en-US/docs/Learn_web_development/Core/Scripting/Event_bubbling)
- [MDN: AbortController](https://developer.mozilla.org/en-US/docs/Web/API/AbortController)
- [W3C: WCAG 2.2 quick reference](https://www.w3.org/WAI/WCAG22/quickref/)
