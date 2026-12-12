# Design learning: handoff and to-do

Updated 2026-12-12. This file lets anyone, the owner or a new Claude session, pick up the design work without the
original conversation.

> **Where things are (2026-12-12).** Lessons 7–16 are **live**: PR #4 squash-merged `design/core-principles` up to
> `773a75a` (dark mode included). Lessons 17–25, `scripts/design-audit/` and `docs/design-lab.html` are on the branch
> **`design/core-principles-2`**, made from `main` after that merge, and not merged yet. This file is on `main` and
> on that branch. Continue there. Don't reuse `design/core-principles`: after the squash merge, a new PR from it
> would conflict.

**The arrangement.** The owner is learning design principles from the basics up to research level, using this site
as the textbook. Each lesson finds a real problem on Learn, explains the principle, fixes the code on a branch,
measures the result before and after, and adds the lesson to a live reference page. The owner learns, and Claude
makes the fixes, tests them and pushes.

## Resume in five minutes

| What | Where |
|---|---|
| Branch | `design/core-principles-2`. Never commit code to `main`: a push to `main` deploys learn.sarvaikam.com |
| Open a PR | https://github.com/satrishabh/learn/pull/new/design/core-principles-2 (lessons 17–25, not opened yet) |
| Reference page (lessons) | https://claude.ai/artifact/QkHtsfo2UagmE3tErkdGUf. Its source is [design-lab.html](design-lab.html); republish that file to update it |
| Audit scripts | [scripts/design-audit/](../scripts/design-audit/) |

```sh
git checkout design/core-principles-2 && npm ci
npm run dev:static                       # http://localhost:5173
npm run build:static                     # content, tokens, 6 design lints, type check, build
npm run test:learning                    # 55 tests
npm i --no-save playwright               # browser checks below
PW_CHANNEL=msedge node scripts/smoke-site.mjs   # every page + tap targets + contrast, about 4.5 min
```

On the owner's work laptop the Playwright Chromium download fails (corporate TLS inspection). Don't turn off
certificate checks. Use the installed Edge with `PW_CHANNEL=msedge`; CI uses the downloaded Chromium as before.

## What the build now enforces

| Check | Rejects | Script |
|---|---|---|
| `lint:colors` | hex colours, `text-white`-style palette classes, `rgb()`/named colours in CSS values | `scripts/check-raw-colors.mjs` |
| `lint:type` | font sizes, line heights and letter spacing outside the type roles | `scripts/check-type-scale.mjs` |
| `lint:radius` | corner radii outside `control` / `card` / `sheet` | `scripts/check-radius.mjs` |
| `lint:spacing` | padding, margin and gap off the 4px grid (0.5 steps allowed for hairlines) | `scripts/check-spacing.mjs` |
| `lint:focus` | `outline-none` and `outline: none` | `scripts/check-focus.mjs` |
| `lint:motion` | raw durations and easing curves | `scripts/check-motion.mjs` |
| smoke test | pages that fail to render; tap targets under 44px on a phone; text under WCAG contrast in light or dark | `scripts/smoke-site.mjs` |
| content build | a learning path without a `goal` | `scripts/build-content.mjs` |

Each lint has an escape-hatch comment (`allow-raw-color`, `allow-raw-type`, `allow-raw-radius`, `allow-off-grid`,
`allow-no-outline`, `allow-raw-motion`) for a deliberate, explained exception.

## Audit scripts (run by hand)

All take `<dist> <repo root>` and use `PW_CHANNEL` like the smoke test. Build first.

| Script | Measures |
|---|---|
| `contrast.cjs` | every text element's contrast as rendered, in light, dark and the four reader themes |
| `focus.cjs` | Tab through pages: visible 2px ring, 3:1 ring contrast, not covered by sticky UI |
| `cls.cjs` | layout shift while data loads slowly (good is 0.1 or less) |
| `states.cjs` | screenshots of every page loading (data held 4s) and failing (data blocked); third argument is the output folder |
| `targets.cjs` | tap targets under 44px at phone width |
| `shots.cjs` | screenshots of seven pages at two widths, for before and after; `SCHEME=dark` for dark |

## Done: 25 lessons

| # | Lesson | Level | Status and commit |
|---|---|---|---|
| 1–6 | Hierarchy, proximity, alignment, contrast, repetition, whitespace (taught on the reference page) | 1 Foundations | no code |
| 7 | Colour by role: `text-white` on the accent became `text-on-accent` | 2 Craft | live (PR #4) |
| 8 | Reuse a role, add a role, enforce it with a lint | 5 Systems | live (PR #4) |
| 9 | One type scale: 412 sizes onto six tokens | 2 Craft | live (PR #4) |
| 10 | Fluid type roles: `hero`, `page-title`, `section-title` | 2 Craft | live (PR #4) |
| 11 | Radius by role and concentric corners | 2 Craft | live (PR #4) |
| 12 | Fold legacy `chrome-*` colours into the main roles | 5 Systems | live (PR #4) |
| 13 | Line-height and letter-spacing roles | 2 Craft | live (PR #4) |
| 14 | Spacing on the 4px grid | 2 Craft | live (PR #4) |
| 15 | 44px touch targets (Fitts's law), checked in the smoke test | 4 Interaction | live (PR #4) |
| 16 | Dark mode that follows the device; reader themes set the app palette | 5 Systems | live (PR #4) |
| 17 | Measure contrast as rendered; placeholders 3.20 to 6.26:1 | 3 Perception | branch, `92189cd` |
| 18 | Visible focus on fields and code panels | 4 Interaction | branch, `61e2259` |
| 19 | Motion tokens (`instant` to `emphasis`) and reduced motion | 4 Interaction | branch, `1f1800b` |
| 20 | Hick's law: onboarding paths grouped by goal | 4 Interaction | branch, `5ee68ba` |
| 21 | Page-shaped skeletons: desktop layout shift 0.16 to 0.02–0.05 | 4 Interaction | branch, `b575ef4` |
| 22 | Forms and feedback: skill map search result announced | 4 Interaction | branch, `0a034de` |
| 23 | Navigation: current section on every page, one name per place | 4 Interaction | branch, `d8b33e0` |
| 24 | Cognitive load: onboarding's next step kept in view | 4 Interaction | branch, `0dd6180` |
| 25 | Gestalt similarity: static labels no longer look pressable | 3 Perception | branch, `b91dbf6` |

Levels 1, 2 and 4 are complete.

## To do

### Decisions for the owner

- [x] **PR #4 merged** (2026-12-12): lessons 7–16 are live, including dark mode that follows the device.
- [ ] **Merge lessons 17–25**: open a PR from `design/core-principles-2`. The live site still has the problems
      lessons 17–18 fix: placeholder text at 3.20:1 and a text-field focus ring that keyboard users can't see.
- [ ] **High-contrast theme.** The tokens define `Sarvaikam-contrast`, but nothing can switch it on. Offer it in
      Settings, or remove it.
- [ ] **Dark onboarding panel.** In dark mode the onboarding card is a large brown `accent-soft` area. It passes
      contrast but feels heavy. Consider `surface` with an accent border.

### Known gaps

- [ ] The Java content service (server build, not deployed) doesn't store a path's `goal`. Paths saved through
      the admin studio would lose it.
- [ ] The marketing site (`satrishabh/sarvaikam`) gets its `tokens.css` from `design-tokens.json`
      (`WEBSITE_DIR`). It doesn't use the removed tokens (checked 2026-12-12), but its `tokens.css` hasn't been
      regenerated since.
- [ ] Focus, layout shift and state checks are run by hand (`scripts/design-audit/`), not in CI.

### Lessons 26–41

| # | Lesson | Level | Likely work on Learn |
|---|---|---|---|
| 26 | Visual weight and scan paths (F and Z patterns) | 3 Perception | Where the eye lands first on home, topic and lesson pages |
| 27 | Preattentive attributes | 3 Perception | Progress and completed states that read at a glance |
| 28 | Colour perception and OKLCH | 3 Perception | Check the palette's perceived lightness steps; consider OKLCH tokens |
| 29 | Component APIs | 5 Systems | Shared Button, Card and Label components instead of class strings |
| 30 | Documenting the system | 5 Systems | A living style-guide page generated from the tokens |
| 31 | Visual regression tests | 5 Systems | Screenshot comparison in CI (`shots.cjs` as the start) |
| 32 | Heuristic evaluation (Nielsen's ten) | 6 Research | Score Learn and file the findings |
| 33 | Usability testing | 6 Research | A five-person test plan and script for onboarding |
| 34 | Metrics and task success | 6 Research | Which events show learning, not just clicks |
| 35 | A/B tests and sample size | 6 Research | When an experiment is worth running on a site this size |
| 36 | Reading HCI research | 6 Research | Fitts, Hick and Miller in the original papers |
| 37 | Norman: affordances and signifiers | 6 Research | Builds on Lesson 25 |
| 38 | Alexander: pattern languages | 6 Research | Write Learn's patterns down |
| 39 | Simon: design as satisficing | 6 Research | Trade-offs recorded so far |
| 40 | Full WCAG 2.2 AA audit | 6 Research | Everything the automated checks can't see |
| 41 | Capstone | all | Redesign one page end to end, with research and measurements |

## How the work has been done (keep doing it)

- **Measure before and after.** Screenshots at 1280 and 390px, the audit scripts, and numbers in the commit
  message. Several "fixes" created new problems that only re-measuring found (Lesson 24 fixed one that Lesson 20
  caused).
- **Check that an audit finding is real before fixing it.** Two findings were false alarms: a focus ring read in the
  same frame as the key press, and text measured halfway through a fade-in. Confirm with a screenshot.
- **Every lint must fail on planted bad examples and on the old code**, not only pass on the new code.
- **Line endings.** The repo has CRLF, LF and mixed files. Edit byte for byte, and before each commit check that
  `git diff --numstat` equals `git diff --ignore-cr-at-eol --numstat`.
- **One lesson per commit**, with a message that says what was found, what changed and the numbers.
- **After each lesson, update the reference page:** a section with a before/after demo, the learning-path chips and
  progress bar, and the cheat-sheet row.
