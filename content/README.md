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
| `examples.json` | How CI runs the worked examples that need more than a standard library, and why the others can't run (see below) |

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

## Worked examples are checked

A lesson's `## Worked example` promises real output. `scripts/check-examples.mjs` takes the first runnable block
there (`python`, `js`/`javascript`, `ts`/`typescript`, `go` or `java`), runs it, and compares its output with the
first ```` ```text ```` block after it, line by line. The *Lesson examples and links* workflow runs it for the
lessons a push changes, and for every lesson each Monday, on the versions the lessons name (Node 24, Python
3.15, Go 1.27, Java 21). The Monday run also checks every reference link.

- Name the file before the block (`` Save as `stats.py` ``); the check uses that name.
- Write the output you actually got. If a line can't be predicted, show it as `<varies: what it is>`; the text
  before the placeholder must still match.
- Code with no `text` block after it is a walkthrough (it needs a service or an account), and isn't run.
- Anything else goes in `examples.json`, keyed `"<topic>/<lesson>"`:

| Key | Use |
|---|---|
| `pip`, `pipIndex` | Python packages, pinned (`"numpy==2.5.5"`), and an extra index (PyTorch CPU wheels) |
| `npm` | npm packages, installed next to the file |
| `goGet`, `goModule` | Go modules to fetch, and the module name the lesson's output shows |
| `maven` | Jars from Maven Central (`"group:artifact:version"`), checked against their `.sha1` |
| `args`, `exitCode`, `stderr` | Command-line arguments; an expected non-zero exit; compare stderr too |
| `ignore` | Regexes for text that differs between runs (timings, IDs); masked on both sides |
| `contains` | For training runs whose numbers move with the CPU: must run and print each string |
| `skip` | Why it can't run in CI (a server, a Maven or Nest project). Required: nothing is skipped silently |

Run it locally with `node scripts/check-examples.mjs --only <topic>/<lesson>`.

More checks guard what readers see:

- `scripts/check-configs.mjs` lints the Dockerfiles, Kubernetes manifests, workflows and Terraform shown in lessons,
  and sends each manifest to a real API server (a kind cluster in CI) with `--dry-run=server`.
- `scripts/check-kube-apply.mjs` deploys the Kubernetes lessons listed under `kubeApply` in `examples.json` and checks
  they become ready, or fail the way a troubleshooting lesson says they should (`"expect": "image-pull-error"`).
- `scripts/check-references.mjs` checks that references to other lessons by step ("the Java Interviews track,
  step 9") name a topic and steps that exist; the Pages build fails otherwise.
- `scripts/check-sql.mjs` runs SQL worked examples in PGlite, the PostgreSQL build pinned in `package.json`, and
  compares the results with the lesson; planner estimates in `EXPLAIN` plans are not compared. It takes lessons
  whose Baseline says "run through PGlite" (SQL Interviews, compact tables) and lessons whose expected output is
  psql's, recognised by the "(N rows)" footer (Databases and SQL; statements run one at a time and errors print as
  psql prints them). `--print` shows the actual output.
- `scripts/smoke-site.mjs` opens every page of the built site in a browser before each deploy; lesson and topic
  pages must show their catalog title.

## Where this came from

The content was converted on 2026-11-30 from the live site's content API, plus the content-service's bundled
seed files, using the rules the new build applies on start-up:
- **60 lessons** were updated to their newer seed text. None had been edited in the studio.
- **Paths** were reordered (V7).
- **Practice:** the 40 bundled exercises.
- **Quick checks:** those bundled for 27 lessons.

The seed files in `services/content-service` are now only history. Edit here.
