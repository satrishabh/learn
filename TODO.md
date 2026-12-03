| done 2026-12-03 || done 2026-12-03 || done 2026-12-03 || done 2026-12-03 |# Learn: static site on GitHub Pages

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
| 1 | Claude | Repo public, Pages source = GitHub Actions, first deploy | done 2026-11-30 |
| 2 | you | DNS for sarvaikam.com (Hostinger): `learn` → GitHub Pages | done 2026-12-03 as A records 185.199.109/110/111.153; add the fourth, 185.199.108.153 (or switch to a CNAME to `satrishabh.github.io`) |
| 3 | Claude | Repo variable `CUSTOM_DOMAIN=learn.sarvaikam.com`, Pages custom domain, re-run, Enforce HTTPS | done 2026-12-03: https://learn.sarvaikam.com serves from Pages; certificate valid until 2027-03-03 (GitHub renews it) |
| 4 | you | From about 2026-12-06: delete the `sarvaikam` project in the AIO portal (it cascades to the cluster release) and remove the learn rule from `dev/native-applications` | cluster release gone |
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
| C6 | More language interviews | Python, Node.js/TypeScript and Go interview topics in the same shape as Java interviews | done 2026-12-03: `python-interviews` (36, lessons 216-225, CPython 3.15.2), `nodejs-interviews` (37, 226-235, Node 24.22.3), `go-interviews` (38, 236-245, go1.27.4); 5 practice exercises each; every example re-run |
| C7 | Deeper interview tracks | Coding, SQL and system design interview topics: more worked problems (4 lessons each today) | done 2026-12-03: coding 246-249 (Python), SQL 250-253 (run on PostgreSQL 19 via PGlite), system design 254-257 (every estimate recomputed); 7 practice exercises |
| C8 | Quick checks everywhere | Quick checks for the lessons that have none (175 of 202 today) | done 2026-12-03: all 257 lessons have quick checks. Errors found while writing them were fixed (Snowflake grants, resource monitor and result cache; Spring `@EnableCaching`, RFC 9457; Redis rate limiter; Helm upgrade; CI scan before push) |
| C9 | Thin lessons everywhere | 114 lessons are under 1.3 KB (the thinnest about 0.4 KB). Expand each to 3-6 KB in the Java-topic format, with a verified worked example where one can run, and rewrite their quick checks to match. Four batches, run in parallel, each reviewed, re-verified and committed on its own: | done 2026-12-03: 119 lessons expanded (114 + 5 just above the cut-off), quick checks rewritten for all of them; every runnable example re-run by the lead before its commit |
| C9a | Infrastructure and cloud (31) | terraform 7, docker 3, kubernetes 4, aws 2, azure 2, gcp 2, ci-cd 3, helm-gitops 4, observability 4. Terraform checked with `terraform fmt`/`validate`, manifests with `kubeconform` or a YAML parse, workflows with `actionlint` | done: Terraform 1.17 runs, hadolint, kubeconform, actionlint, promtool, otelcol, Helm 4.3 renders |
| C9b | Languages and backend (28) | java 5 (full-stack guides), nodejs 4, python 2, golang 2, spring-boot 4, typescript-nestjs 4, microservices 4, redis 3. Examples run on the pinned JDK, Python, Go and Node | done: JDK 21 (+H2), Spring Boot 4.2 tests offline, NestJS 12, Node 24, Python 3.15, Go 1.27; Redis on fakeredis |
| C9c | AI and ML (23) | machine-learning 3, deep-learning 5, transformers 3, llms 4, mlops 4, vector-databases 4. Examples run on CPython with hash-checked wheels (NumPy, scikit-learn, PyTorch CPU) | done: scikit-learn 1.9, PyTorch 2.15 CPU, MLflow 3.18, MCP SDK (protocol 2026-07-28) |
| C9d | Data and interview starters (32) | databases-sql 4, databricks 3, snowflake 3, kafka 3; the starter lessons of behavioral 4, coding 4, system design 4, SQL 3 and DevOps/cloud 4 interviews. SQL runs on PGlite | done: PostgreSQL 19 on PGlite; Kafka code compiled against 4.4 jars; Databricks/Snowflake are walkthroughs |
| C10 | Small accuracy fixes | `terraform/state-and-backends`: S3 locking with `use_lockfile` (DynamoDB locking is deprecated). `kafka/produce-consume`: explain keys, partitions, consumer groups and offsets | done 2026-12-03 |
| C11a | Practice for every topic | 38 new exercises: two each for the nine topics with none, one more for the twenty with one. Every topic has at least two (106 in all) | done 2026-12-03 |
| C11b | Examples and links in CI | `scripts/check-examples.mjs` + `content/examples.json` + the *Lesson examples and links* workflow: changed lessons on every push, everything plus a link check every Monday. 109 examples pass on Linux; 17 skipped with a reason; two full runs green in a row. It found and fixed a racy event-loop example | done 2026-12-03 |
| C11c | Workflow upkeep | Actions bumped to current majors (checkout v7, setup-* v7/v6, Pages v5). The secret scan had been failing since 31eb217 on a trace ID in example output: recorded in `.gitleaksignore` | done 2026-12-03 |
| C12a | Multi-file examples in CI | Project mode (`scripts/example-projects.mjs`): Spring Boot 4.2 and NestJS 12 scaffolds, servers started and called with the lesson curl commands. 16 of the 17 skipped examples now run; 125 pass in CI. Only `python/environments` is skipped (its output depends on the reader environment). Fixed three lessons whose curl output was shown one response per line when it prints on one | done 2026-12-03 |
| C12b | Config in lessons linted | `scripts/check-configs.mjs`: Dockerfiles (hadolint), Kubernetes manifests (kubeconform), workflows (actionlint), Terraform (`terraform fmt`), JSON. 48 blocks valid. Runs on every lesson change, tools checksum-verified | done 2026-12-03 |
| C12c | Links and versions | Two bot-blocking FDE blog links replaced (OWASP, Google SRE book). `scripts/list-baselines.mjs` + *Quarterly version review* workflow: opens an issue each quarter listing every lesson baseline and CI pin | done 2026-12-03 |
| C13a | Baselines everywhere | The 74 lessons without a **Baseline** line have one (nine say concepts only); their version-specific claims were checked against current docs and corrected (ingress-nginx retired, Vertex AI renamed, Java 25 `void main`, Snowflake task syntax and more). `list-baselines.mjs` reports 0 missing | done 2026-12-03 |
| C13b | Docker and Kubernetes in CI | Five Docker lessons build and run their images in CI (health checks, read-only hardening, volumes and networks, Compose health); every Kubernetes manifest is applied with `--dry-run=server` to a kind cluster. Seven lessons no longer describe the author machine | done 2026-12-03 |
| C14 | Kubernetes for real; site smoke test | `scripts/check-kube-apply.mjs`: five Kubernetes lessons deploy to the kind cluster in CI and must become ready (the troubleshooting lesson must fail with its deliberate image-pull fault). `scripts/smoke-site.mjs`: every built page (345) renders in Chromium with its catalog title before each deploy; proven to catch a broken data file | done 2026-12-03 |
| C15 | Crack the Java AI interview | Requested 2026-12-03. Four new Interview Preparation topics plus a learning path, researched against official docs, every runnable example in CI. Curriculum reference for the AI side: the charlie-aashutosh GitHub repositories (ML, transformers, LangChain/LangGraph/CrewAI workflows, RAG, agentic RAG, prompt engineering, capstones), used for scope only (no licence, nothing copied) | done 2026-12-03: 37 lessons in 4 topics (every lesson tiered Starter, Beginner, Intermediate, Final), 27 practice exercises, 111 quick checks, the Crack the Java AI Interview learning path and 4 Interview prep cards. All 37 worked examples run in CI |
| C15a | Java 8 to 25 interviews (topic 39, lessons 258-267) | Functional interfaces (Predicate, Function, Consumer, Supplier, operators, composition), Java 8, 9-11, 12-15, 16-17, 18-21, 22-25 features with JEP sources, migration questions, a tiered mock (Starter, Beginner, Intermediate, Final) | done 2026-12-03 |
| C15b | Spring interviews (topic 40, lessons 268-277) | Core Spring, Spring Boot, MVC/REST, Data/JPA and transactions, Security, testing, Spring Batch, Spring Cloud, production, mock. Every lesson tiered Starter, Beginner, Intermediate, Final | done 2026-12-03 |
| C15c | Spring AI interviews (topic 41, lessons 278-289) | Spring AI core, embeddings and vector stores, RAG, BM25 and hybrid retrieval, RAG evaluation, LLM classification, tool calling, MCP and agentic patterns, model landscape (verified December 2026), production, Java vs Python frameworks, mock | done 2026-12-03 |
| C15d | Crack the Java AI Interview (topic 42, lessons 290-294) | Roadmap and 12-week schedule, Java recent developments vs other languages, AI service system design, capstone (problem, solution, test, deploy), final mock; learning path; Interview prep cards; practice exercises | done 2026-12-03 |
| C16 | Loop upkeep (every 5 minutes from 2026-12-03) | No example skipped any more (python/environments runs in CI); nine more lessons show a checked output block (LLMs, transformers, ML, deep learning); Maven cache and 10-minute limit for project examples; time limits on every ci job; Crack the Java AI Interview is the first path; topic pages open their own exercises; a Java AI warm-up on Interview prep; `check-references.mjs` (lesson step references, app exercise ids and interview cards) in the Pages build; README brought up to date. Former walkthroughs now checked: Kafka exactly-once against a real broker, Kafka Streams with `TopologyTestDriver`, and three Databricks lessons in PySpark 4.3.0 local mode (Spark basics plan, Structured Streaming checkpoint and dedup, broadcast vs sort-merge join; corrected the join lesson's shuffle count). Only `snowflake/snowpark-cortex` stays a walkthrough: Snowpark 1.59 needs Python below 3.15 and Cortex runs only in Snowflake. Ten thin Java lessons (230-350 words) rewritten as full lessons with checked examples: atomics and coordination, threads and the JMM, CompletableFuture and structured concurrency (JDK 27 seventh preview; scoped values final in 25), GC (G1 default everywhere in JDK 27), JVM internals (AOT cache, compact headers), JFR performance lab, locks and deadlocks, executors and cancellation, virtual threads and pinning (JEP 491), modern Java design. `scripts/check-sql.mjs` runs the eight SQL Interviews examples in PGlite 0.6.1 in the Pages build; window functions lesson expanded. Kafka produce-consume and FDE measuring impact gained checked worked examples. ci image build retries Maven Central 429s. Six Terraform lessons on the local, random and archive providers are applied in CI (Terraform 1.17.3; `terraform test` included); fixed "your id will differ" where the id is a content hash and Windows paths in expected output. `check-sql.mjs` also runs psql-format lessons (recognised by the row-count footer, statements one at a time, errors as psql prints them): Databases and SQL plus the system design data model. Kafka core-concepts tour is a script CI runs against a broker. CI installs promtool 3.16.0, Helm 4.3.2 and kubectl 1.37.3 (checksums verified) for the Prometheus rules, Helm chart and Kustomize overlay lessons. Docker containers-vs-VMs (its curl now retries while nginx starts) and MLflow model serving run in CI. The weekly link check also verifies that every GitHub Action pinned to a SHA in a lesson matches its version comment. Maven Central 429s are retried: a 60 s request timeout and 5 retries for Maven in the examples job, and retries with backoff for the jars the checker downloads itself. Spring Boot native-and-deploy's jar layers are checked. Java Interviews gained four practice exercises (PECS, close() hiding the error, virtual threads exhausting HikariCP, a G1 humongous-allocation incident). Accuracy review: every code-bearing practice outline and the Java, Spring, Spring AI and Crack the Java AI quick checks checked against compilers, sources and docs; fixed a stream-report model answer that did not compile, JEP 543, 544 and 401 now integrated for JDK 28, the Node 24/26 LTS schedule, Kafka share groups (production-ready in 4.2, not added), and @MockBean removed in Boot 4. Versions checked current for Java, Node, Python, Go, Kubernetes, Terraform and the Spring and Kafka libraries. The Pages smoke test uses the runner's Chrome (69 s instead of up to 12 min) and the job has a 20-minute limit. CI: 204 examples and 15 SQL lessons pass | in progress |

**How the content is verified:** worked examples are re-run from the lesson text with the pinned runtimes in
`D:\2026\.tools-bin` (`jdk`, `python`, `go-sdk`, Node 24) and SQL on PGlite, and the output must match the
lesson's `text` block exactly. Every reference link must return HTTP 200.

## Known differences from the server site

- No accounts, so the 3 existing accounts and 4 completed lessons on the server don't carry over.
- Progress lives in one browser: it doesn't follow a learner to another device.
- No content studio: content changes are commits to `content/`.
