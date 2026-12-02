# Learn: static site on GitHub Pages

Updated 2026-11-30. Learn is a static site with no server, like Beltaly. The content is in `content/`; the
[Pages workflow](.github/workflows/pages.yml) builds and deploys every push to `main`. The repo is public
(`satrishabh/learn`). **you** = needs your hands or DNS; **Claude** = I do it.

## Done

- [x] Repo split out of sarvaikam and aio-gitops; the web app is the repo root.
- [x] `content/` converted from the live content API (all 240 responses reproduced exactly), with the new build's
      start-up rules applied:
      - 60 lessons updated to their newer seed text;
      - paths reordered (V7);
      - 40 practice exercises;
      - quick checks for 27 lessons.
- [x] Static mode (`src/staticApi.ts`):
      - content from `data/*.json`;
      - progress, bookmarks and settings in the browser;
      - search in the browser;
      - sign-in, accounts and admin hidden.
- [x] Tested in headless Chrome: pages render; completing a lesson persists across a reload and is counted;
      search finds lessons; bookmarks save.
- [x] The compose/server release (`release.yml`, `gitops/`) is removed. It's in git history if ever needed.

## Next

| # | Owner | Task | Done when |
|---|---|---|---|
| 1 | Claude | Repo public, Pages source = GitHub Actions, first deploy | https://satrishabh.github.io/learn/ serves |
| 2 | you | DNS for sarvaikam.com: `learn` CNAME → `satrishabh.github.io` (replacing the A record to the AKS ingress) | `nslookup learn.sarvaikam.com` → github.io |
| 3 | Claude | Repo variable `CUSTOM_DOMAIN=learn.sarvaikam.com`, Pages custom domain, re-run, Enforce HTTPS once the certificate is issued | https://learn.sarvaikam.com from Pages |
| 4 | you | After a few days: delete the `sarvaikam` project in the AIO portal (it cascades to the cluster release) and remove the learn rule from `dev/native-applications` | cluster release gone |
| 5 | Claude | Optional: remove `services/`, `docker/`, `deploy/` and `infra/` and the server-only pages, if the server build is no longer wanted | PR merged |

## Content schedule

Content is the main work now. Each batch is one commit: lessons, quick checks and practice exercises together,
checked by `npm run content` and the learning tests, and the worked examples compiled and run on JDK 21 before
their expected output is written down.

| # | Batch | What | Status |
|---|---|---|---|
| C1 | Java interviews: foundations | New topic `java-interviews` (id 35) in Interview Preparation. STARTER lessons: how Java interviews work; equality, strings and pass-by-value; OOP and immutability; exceptions and resources | done 2026-12-03 |
| C2 | Java interviews: core APIs | INTERMEDIATE: collections internals (HashMap); generics; lambdas, streams and Optional; coding rounds in idiomatic Java | done 2026-12-03 |
| C3 | Java interviews: depth | ADVANCED: concurrency; JVM memory, class loading and GC; Spring and Spring Boot | done 2026-12-03 |
| C4 | Java interviews: senior | DEEP_DIVE: production debugging scenarios; a full mock interview and a two-week plan. 6 practice exercises and 32 quick-check questions; a card on the Interview prep page; topic added to the Backend path | done 2026-12-03 |
| C5 | Thin Java lessons | Expand `oop-records` (0.5 KB), `modern-patterns`, `jvm-internals` (under 1 KB) to the depth of the other Java lessons, and merge or differentiate the two "Modern Java patterns and clean code" lessons | done 2026-12-03: all three rewritten with verified examples and quick checks; lesson 51 retitled "Java 17 to 21 features: switch, record patterns and text blocks" |
| C6 | More language interviews | Python, Node.js/TypeScript and Go interview topics in the same shape as Java interviews | in progress |
| C7 | Deeper interview tracks | Coding, SQL and system design interview topics: more worked problems (4 lessons each today) | later |
| C8 | Quick checks everywhere | Quick checks for the lessons that have none (175 of 202 today) | later |

## Known differences from the server site

- No accounts, so the 3 existing accounts and 4 completed lessons on the server don't carry over.
- Progress lives in one browser: it doesn't follow a learner to another device.
- No content studio: content changes are commits to `content/`.
