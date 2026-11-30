# Learn content

Everything the site shows comes from this folder. Edit it, push to `main`, and the Pages workflow validates and
publishes it. There is no admin studio: a commit is the edit, and reverting the commit undoes it.

| File | What |
|---|---|
| `catalog.json` | Categories → topics → lessons, in display order (lesson order is computed, see below) |
| `lessons/<topic>/<lesson>.md` | One lesson's body: GitHub-flavoured Markdown (tables, fenced code). Raw HTML is not rendered |
| `paths.json` | Learning paths: `slug`, `name`, `subtitle`, `description`, `icon`, `tone`, `priority` (display order), `topics` (topic slugs), `outcomes` |
| `practice.json` | Practice-room exercises |
| `quick-checks.json` | `"<topic>/<lesson>": [{ "question", "options": [...], "answer": <index of the right option>, "explain" }]`. Options are shown in a stable shuffled order |
| `reels.json` (optional) | Reels. Missing means none |

## Add a lesson

1. Write `lessons/<topic-slug>/<lesson-slug>.md`. The slug is lowercase-with-dashes.
2. In `catalog.json`, add it to the topic's `lessons`:
   `{ "id": <new id>, "slug": "<lesson-slug>", "title": "…", "step": <n>, "stage": "STARTER" }`
   - **id:** one more than the largest lesson id in the file. **Never reuse or change an id**, because learners'
     progress and bookmarks are stored by id.
   - **stage:** `STARTER`, `INTERMEDIATE`, `ADVANCED` or `DEEP_DIVE`.
   - **Order within a topic:** by stage, then `step`, then `id`. Previous and next follow that order.
3. Preview locally with `npm run dev:static`, or just push.

Topics and categories work the same way: they need a unique `id` and `slug`, plus `name` and `summary`/`description`.
`npm run content` checks everything (unique ids and slugs, every lesson file present, quick-check answers in
range, paths naming real topics). It fails naming the file and the field, so a broken edit never publishes.

## Where this came from

The content was converted on 2026-11-30 from the live site's content API, plus the content-service's bundled
seed files, using the rules the new build applies on start-up:
- **60 lessons** were updated to their newer seed text. None had been edited in the studio.
- **Paths** were reordered (V7).
- **Practice:** the 40 bundled exercises.
- **Quick checks:** those bundled for 27 lessons.

The seed files in `services/content-service` are now only history. Edit here.
