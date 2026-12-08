const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const {
  pathTopics,
  progressPercent,
  topicState,
  groupedLessons,
  orderedLessons,
} = require("../.cache/learning-tests/learning.js");

test("levels preserve lessons and sequence while keeping deep dives optional", () => {
  const lessons = [
    { id: 1, slug: "internals", stage: "DEEP_DIVE", stepNumber: 1 },
    { id: 2, slug: "locks", stage: "ADVANCED", stepNumber: 2 },
    { id: 3, slug: "setup", stage: "STARTER", stepNumber: 3 },
    { id: 4, slug: "legacy", stepNumber: 4 },
  ];
  assert.deepEqual(orderedLessons(lessons).map(l => l.slug), ["setup", "legacy", "locks", "internals"]);
  const groups = groupedLessons(lessons);
  assert.equal(groups.length, 4);
  assert.equal(groups[1].lessons.length, 0);
  assert.match(groups[3].description, /Optional/);
  assert.equal(new Set(groups.flatMap(g => g.lessons.map(l => l.id))).size, lessons.length);
  assert.equal(lessons[0].slug, "internals");
});
const learningPaths = require('../services/content-service/src/main/resources/engineering-paths.json');
const practiceQuestions = require('../services/content-service/src/main/resources/practice-questions.json');

test("a learning path preserves its sequence while omitting unpublished and empty topics", () => {
  const path = learningPaths.find(p => p.slug === "backend");
  const java = { slug: "java", lessonCount: 4 };
  const sql = { slug: "databases-sql", lessonCount: 3 };
  const empty = { slug: "spring-boot", lessonCount: 0 };
  const result = pathTopics(path, [{ topics: [sql, empty, java] }]);
  assert.deepEqual(
    result.map((t) => t.slug),
    ["java", "databases-sql"],
  );
  assert.equal(
    result.reduce((n, t) => n + t.lessonCount, 0),
    7,
  );
});

test("an empty topic is not presented as complete and progress stays bounded", () => {
  assert.equal(topicState(0, 0), "No lessons yet");
  assert.equal(progressPercent(0, 0), 0);
  assert.equal(progressPercent(20, 4), 100);
  assert.equal(topicState(0, 4), "Not started");
  assert.equal(topicState(2, 4), "In progress");
  assert.equal(topicState(4, 4), "Complete");
});

const seedDir = path.resolve(
  __dirname,
  "../services/content-service/src/main/resources/seed",
);
const published = new Map();
const lessonKeys = new Set();
for (const file of fs.readdirSync(seedDir).filter((f) => f.endsWith(".json"))) {
  const data = JSON.parse(
    fs.readFileSync(path.join(seedDir, file), "utf8").replace(/^\uFEFF/, ""),
  );
  for (const category of data)
    for (const topic of category.topics) {
      for (const lesson of topic.lessons) {
        const key = `${topic.slug}/${lesson.slug}`;
        assert.ok(!lessonKeys.has(key), `Duplicate lesson: ${key}`);
        lessonKeys.add(key);
        assert.ok(["STARTER", "INTERMEDIATE", "ADVANCED", "DEEP_DIVE"].includes(lesson.stage), `Missing or invalid level: ${key}`);
      }
      published.set(
        topic.slug,
        (published.get(topic.slug) || 0) + topic.lessons.length,
      );
    }
}

test("career paths link to real lesson-bearing catalogue topics without duplicates", () => {
  for (const path of learningPaths) {
    assert.equal(new Set(path.topics).size, path.topics.length, path.slug);
    for (const slug of path.topics)
      assert.ok(
        published.get(slug) > 0,
        `${path.slug} links to missing content ${slug}`,
      );
  }
});

test("practice question links, timer suggestions, hints, and review data are complete", () => {
  assert.equal(
    new Set(practiceQuestions.map((q) => q.id)).size,
    practiceQuestions.length,
  );
  const supported = new Set([
    "Coding",
    "System design",
    "SQL",
    "Behavioral",
    "Cloud & DevOps",
    "AI engineering",
  ]);
  for (const q of practiceQuestions) {
    assert.ok(
      published.get(q.topic) > 0,
      `${q.id}: missing related lesson topic`,
    );
    assert.ok(supported.has(q.category), q.id);
    assert.ok([5, 10, 15, 20, 30].includes(q.minutes), q.id);
    assert.ok(
      q.prompt.length > 50 &&
        q.constraints.length >= 2 &&
        q.hints.length >= 1 &&
        q.criteria.length >= 3 &&
        q.outline.length >= 3,
      q.id,
    );
  }
});

const {
  readReaderPreferences,
  saveReaderPreferences,
  defaultReaderPreferences,
} = require("../.cache/learning-tests/readerPreferences.js");
function withStorage(t, implementation) {
  const previous = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: implementation,
  });
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, "localStorage", previous);
    else delete globalThis.localStorage;
  });
}
test("reader settings safely recover from malformed or unsupported saved values", (t) => {
  withStorage(t, { getItem: () => "{broken" });
  assert.deepEqual(readReaderPreferences(), defaultReaderPreferences);
  globalThis.localStorage.getItem = () =>
    JSON.stringify({
      size: 200,
      font: "unknown",
      theme: "unknown",
      spacing: "unknown",
    });
  assert.deepEqual(readReaderPreferences(), defaultReaderPreferences);
});
test("reader settings round-trip without changing lesson or account data", (t) => {
  const stored = new Map();
  withStorage(t, {
    getItem: (key) => stored.get(key),
    setItem: (key, value) => stored.set(key, value),
  });
  const settings = {
    size: 22,
    font: "serif",
    theme: "night",
    spacing: "compact",
  };
  assert.equal(saveReaderPreferences(settings), true);
  assert.deepEqual(readReaderPreferences(), settings);
  assert.deepEqual([...stored.keys()], ["sarvaikam.reader.v1"]);
});
test("blocked browser storage does not break the reader", (t) => {
  withStorage(t, {
    getItem: () => {
      throw new Error("Blocked");
    },
    setItem: () => {
      throw new Error("Blocked");
    },
  });
  assert.deepEqual(readReaderPreferences(), defaultReaderPreferences);
  assert.equal(saveReaderPreferences(defaultReaderPreferences), false);
});

test("backend path seed follows the requested engineering priority", () => {
  const ordered = [...learningPaths].sort((a, b) => a.priority - b.priority);
  assert.deepEqual(ordered.map(p => p.slug), ['gen-ai', 'ai-ml', 'cloud', 'backend', 'full-stack', 'forward-deployed']);
  assert.deepEqual(ordered.map(p => p.priority), [1, 2, 3, 4, 5, 6]);
});

const { nextInPath } = require("../.cache/learning-tests/learning.js");
const { practiceForTopic } = require("../.cache/learning-tests/practice.js");

test("finishing a topic leads to the next published topic, preferring the followed path", () => {
  const paths = [
    { slug: "backend", priority: 4, topics: ["java", "spring-boot", "databases-sql"] },
    { slug: "full-stack", priority: 5, topics: ["java", "react"] },
  ];
  const categories = [{ topics: [
    { slug: "java", lessonCount: 3 }, { slug: "spring-boot", lessonCount: 0 },
    { slug: "databases-sql", lessonCount: 2 }, { slug: "react", lessonCount: 4 },
  ] }];
  assert.equal(nextInPath("java", paths, categories).topic.slug, "databases-sql", "skips empty topics, highest priority first");
  assert.equal(nextInPath("java", paths, categories, "full-stack").topic.slug, "react", "the followed path wins");
  assert.equal(nextInPath("databases-sql", paths, categories), null, "last topic of every path");
  assert.equal(nextInPath("unknown", paths, categories), null);
});

test("practice opens the topic's own exercise when there is one", () => {
  const sql = practiceForTopic("sql-interviews", practiceQuestions);
  assert.equal(sql.topic, "sql-interviews");
  assert.equal(practiceForTopic("no-such-topic", practiceQuestions), undefined);
});

const { timerOptions } = require("../.cache/learning-tests/practice.js");

test("the timer offers each exercise's own suggested length", () => {
  assert.deepEqual(timerOptions(15), [5, 10, 15, 20, 30]);
  assert.deepEqual(timerOptions(25), [5, 10, 15, 20, 25, 30]);
  assert.deepEqual(timerOptions(45), [5, 10, 15, 20, 30, 45]);
  assert.deepEqual(timerOptions(0), [5, 10, 15, 20, 30]);
});

test("the site's practice exercises are complete and point at real topics", () => {
  const exercises = require("../content/practice.json");
  const catalog = require("../content/catalog.json");
  const lessonsByTopic = new Map();
  for (const category of catalog)
    for (const topic of category.topics) lessonsByTopic.set(topic.slug, topic.lessons.length);
  const categories = new Set(["Coding", "System design", "SQL", "Behavioral", "Cloud & DevOps", "AI engineering"]);
  const levels = new Set(["Foundation", "Beginner", "Intermediate", "Advanced"]);
  assert.equal(new Set(exercises.map((q) => q.id)).size, exercises.length, "exercise ids are unique");
  for (const q of exercises) {
    assert.match(q.id, /^[a-z0-9]+(-[a-z0-9]+)*$/, `${q.id}: id is a lower-case slug`);
    assert.ok(lessonsByTopic.get(q.topic) > 0, `${q.id}: topic ${q.topic} has lessons`);
    assert.ok(categories.has(q.category), `${q.id}: category ${q.category}`);
    assert.ok(levels.has(q.difficulty), `${q.id}: difficulty ${q.difficulty}`);
    assert.ok(Number.isInteger(q.minutes) && q.minutes > 0 && q.minutes <= 60, `${q.id}: minutes ${q.minutes}`);
    assert.ok(timerOptions(q.minutes).includes(q.minutes), `${q.id}: the timer offers ${q.minutes} minutes`);
    assert.ok(q.title.length > 0 && q.prompt.length > 50, `${q.id}: title and prompt`);
    assert.ok(q.constraints.length >= 2 && q.hints.length >= 1 && q.criteria.length >= 3 && q.outline.length >= 3,
      `${q.id}: constraints, hints, criteria and outline`);
    for (const list of [q.constraints, q.hints, q.criteria, q.outline])
      for (const item of list) assert.ok(typeof item === "string" && item.trim().length > 0, `${q.id}: empty list item`);
  }
  for (const [topic, count] of lessonsByTopic)
    if (count > 0)
      assert.ok(exercises.filter((q) => q.topic === topic).length >= 3, `${topic} has at least three exercises`);
});

test("quick-check answers are not guessable from their position", () => {
  const checks = require("../content/quick-checks.json");
  const positions = [0, 0, 0, 0];
  let total = 0;
  for (const [lesson, questions] of Object.entries(checks))
    for (const q of questions) {
      const options = q.options.map((o) => o.trim().toLowerCase());
      assert.equal(new Set(options).size, options.length, `${lesson}: repeated option in "${q.question}"`);
      assert.ok(q.explain && q.explain.trim().length > 0, `${lesson}: "${q.question}" explains its answer`);
      const longestWrong = Math.max(...q.options.filter((_, i) => i !== q.answer).map((o) => o.length));
      assert.ok(q.options[q.answer].length < 1.2 * longestWrong,
        `${lesson}: the right answer to "${q.question}" stands out by length; make the wrong options as specific`);
      positions[q.answer]++;
      total++;
    }
  for (const [i, count] of positions.entries())
    assert.ok(count / total > 0.18 && count / total < 0.32, `option ${i + 1} is the right answer ${count} of ${total} times`);
});

test("always picking the longest quick-check option does not pay off more than it does today", () => {
  // A blind guess scores 25%. Picking the longest option scored 42% in December 2026 because right answers tend to be
  // the most carefully worded. Distractors were reworded topic by topic until it scored 30%; keep it there or lower.
  const CEILING = 0.301;
  const checks = Object.values(require("../content/quick-checks.json")).flat();
  let expected = 0;
  for (const q of checks) {
    const lengths = q.options.map((o) => o.length);
    const longest = lengths.flatMap((n, i) => (n === Math.max(...lengths) ? [i] : []));
    if (longest.includes(q.answer)) expected += 1 / longest.length; // ties: the guesser picks one of them at random
  }
  const score = expected / checks.length;
  assert.ok(score <= CEILING, `picking the longest option scores ${(score * 100).toFixed(1)}%, above the ${CEILING * 100}% ceiling`);
});

test("ruling out absolute words, then picking the longest option, does not pay off more than it does today", () => {
  // Test-wise readers cross out options with "always", "never", "only" and the like, then take the longest one left.
  // That scored 36.5% in December 2026, partly because lengthened distractors picked up such words; rewording brought it to 31.9%.
  const CEILING = 0.319;
  const absolute = /\b(always|never|only|every|all|any|none|nothing|cannot|can't)\b/i;
  const checks = Object.values(require("../content/quick-checks.json")).flat();
  let expected = 0;
  for (const q of checks) {
    let left = q.options.flatMap((o, i) => (absolute.test(o) ? [] : [i]));
    if (left.length === 0) left = [0, 1, 2, 3];
    const longest = Math.max(...left.map((i) => q.options[i].length));
    const picks = left.filter((i) => q.options[i].length === longest);
    if (picks.includes(q.answer)) expected += 1 / picks.length;
  }
  const score = expected / checks.length;
  assert.ok(score <= CEILING, `ruling out absolutes, then picking the longest, scores ${(score * 100).toFixed(1)}%, above the ${CEILING * 100}% ceiling`);
});

test("every lesson has at least three well-formed quick checks", () => {
  const checks = require("../content/quick-checks.json");
  const catalog = require("../content/catalog.json");
  const lessons = new Set();
  for (const c of catalog) for (const t of c.topics) for (const l of t.lessons) lessons.add(`${t.slug}/${l.slug}`);
  for (const lesson of lessons) assert.ok((checks[lesson] ?? []).length >= 3, `${lesson} has at least three quick checks`);
  for (const [lesson, questions] of Object.entries(checks)) {
    assert.ok(lessons.has(lesson), `quick checks for ${lesson} belong to a lesson in the catalog`);
    for (const q of questions) {
      assert.equal(q.options.length, 4, `${lesson}: "${q.question}" has four options`);
      assert.ok(Number.isInteger(q.answer) && q.answer >= 0 && q.answer < 4, `${lesson}: "${q.question}" has a valid answer`);
    }
  }
});

test("lessons refer to other lessons by their exact catalog titles", () => {
  const fs = require("node:fs");
  const path = require("node:path");
  const catalog = require("../content/catalog.json");
  const titles = new Set();
  const files = [];
  for (const c of catalog)
    for (const t of c.topics)
      for (const l of t.lessons) {
        titles.add(l.title);
        files.push(`${t.slug}/${l.slug}`);
      }
  for (const lesson of files) {
    const body = fs.readFileSync(path.join(__dirname, "../content/lessons", `${lesson}.md`), "utf8");
    // Quoted text on the Prerequisites line names lessons, as do phrases such as: the lesson "Title".
    const prerequisites = /Prerequisites:\*\*(.*)/.exec(body.split("\n", 1)[0])?.[1] ?? "";
    const refs = [...prerequisites.matchAll(/"([^"]+)"/g), ...body.matchAll(/(?:lesson|deep dive),? "([^"]+)"/g)];
    for (const [, title] of refs)
      assert.ok(titles.has(title), `${lesson}: "${title}" is not the title of any lesson in the catalog`);
  }
});

test("every lesson ends with References that cite at least one https source", () => {
  const catalog = require("../content/catalog.json");
  for (const c of catalog)
    for (const t of c.topics)
      for (const l of t.lessons) {
        const lesson = `${t.slug}/${l.slug}`;
        const body = fs.readFileSync(path.join(__dirname, "../content/lessons", `${lesson}.md`), "utf8").replace(/\r\n/g, "\n");
        const prose = body.replace(/```[\s\S]*?```/g, ""); // a "## " line inside a code block is not a heading
        const headings = [...prose.matchAll(/^## (.*)$/gm)];
        const last = headings.at(-1);
        assert.equal(last?.[1], "References", `${lesson}: the last section is "## References"`);
        const references = prose.slice(last.index);
        assert.match(references, /\]\(https:\/\/[^)\s]+\)/, `${lesson}: References links at least one source`);
        assert.doesNotMatch(prose, /\]\(http:\/\//, `${lesson}: links use https`);
      }
});

const { snippetParts } = require("../.cache/learning-tests/search.js");

test("search snippets split into plain and matched text without HTML", () => {
  assert.deepEqual(snippetParts("a \u0002vector\u0003 <b>store</b> \u0002db\u0003"), [
    { text: "a ", match: false },
    { text: "vector", match: true },
    { text: " <b>store</b> ", match: false },
    { text: "db", match: true },
  ]);
  assert.deepEqual(snippetParts("no matches"), [{ text: "no matches", match: false }]);
  assert.deepEqual(snippetParts("cut \u0002off"), [{ text: "cut ", match: false }, { text: "off", match: true }]);
});

const { quickCheckScore } = require("../.cache/learning-tests/quickCheck.js");

test("quick check scores right answers and treats skipped questions as wrong", () => {
  const questions = [{ answer: 1 }, { answer: 0 }, { answer: 2 }];
  assert.equal(quickCheckScore(questions, [1, 0, 2]), 3);
  assert.equal(quickCheckScore(questions, [1, 1, undefined]), 1);
  assert.equal(quickCheckScore(questions, []), 0);
});

const { needsOnboarding } = require("../.cache/learning-tests/learning.js");

test("onboarding shows once per account until a path is chosen or it is skipped on this device", () => {
  const fresh = { id: "u1", learningPreferences: null };
  assert.equal(needsOnboarding(null, ""), false, "signed out");
  assert.equal(needsOnboarding(fresh, ""), true);
  assert.equal(needsOnboarding(fresh, "u1"), false, "skipped here");
  assert.equal(needsOnboarding(fresh, "someone-else"), true, "another account skipped");
  assert.equal(needsOnboarding({ id: "u1", learningPreferences: { path: "gen-ai", dailyGoal: 3 } }, ""), false);
});

const { redirectProblems } = require("../scripts/redirects.mjs");
const { redirectTarget, withMovedTopics } = require("../.cache/learning-tests/redirects.js");

test("the content build rejects redirects that hide a live page or point nowhere", () => {
  const pages = new Set(["/topics/java", "/topics/java/threads", "/topics/java-concurrency/threads"]);
  assert.deepEqual(redirectProblems([], pages), []);
  assert.deepEqual(redirectProblems([{ from: "/topics/jvm-old/threads", to: "/topics/java-concurrency/threads" }], pages), []);
  const bad = redirectProblems(
    [
      { from: "/topics/java/old", to: "/topics/java-concurrency/missing" },
      { from: "/topics/java/threads", to: "/topics/java-concurrency/threads" },
      { from: "/topics/java/old", to: "/topics/java/threads" },
      { from: "https://example.com/x", to: "/topics/java" },
      { from: "/topics/java/x", to: "/topics/Java" },
    ],
    pages,
  );
  assert.equal(bad.length, 5);
  assert.match(bad[0], /does not exist/);
  assert.match(bad[1], /still a live page/);
  assert.match(bad[2], /listed twice/);
  assert.match(bad[3], /from must be/);
  assert.match(bad[4], /to must be/);
  assert.deepEqual(redirectProblems({}, pages), ["must be a list of { from, to } entries"]);
});

test("old lesson addresses resolve to the new ones, with or without a trailing slash", () => {
  const moved = [{ from: "/topics/java/threads", to: "/topics/java-concurrency/threads" }];
  assert.equal(redirectTarget("/topics/java/threads", moved), "/topics/java-concurrency/threads");
  assert.equal(redirectTarget("/topics/java/threads/", moved), "/topics/java-concurrency/threads");
  assert.equal(redirectTarget("/topics/java", moved), null);
  assert.equal(redirectTarget("/", moved), null);
});

test("content/redirects.json is valid against the current catalogue", () => {
  const catalog = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "content", "catalog.json"), "utf8"));
  const pages = new Set(
    catalog.flatMap((c) => c.topics.flatMap((t) => [`/topics/${t.slug}`, ...t.lessons.map((l) => `/topics/${t.slug}/${l.slug}`)])),
  );
  const ids = new Map(catalog.flatMap((c) => c.topics.flatMap((t) => t.lessons.map((l) => [`/topics/${t.slug}/${l.slug}`, l.id]))));
  const redirects = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "content", "redirects.json"), "utf8"));
  assert.deepEqual(redirectProblems(redirects, pages, ids), []);
  // Every moved lesson carries its id, so saved progress follows it.
  for (const entry of redirects)
    if (entry.from.split("/").length === 4) assert.ok(Number.isInteger(entry.lessonId), `${entry.from} has a lessonId`);
});

test("a moved lesson keeps its id, and saved progress and bookmarks follow it to the new topic", () => {
  const pages = new Set(["/topics/java-concurrency/threads"]);
  const ids = new Map([["/topics/java-concurrency/threads", 60]]);
  const move = { from: "/topics/java/threads", to: "/topics/java-concurrency/threads", lessonId: 60 };
  assert.deepEqual(redirectProblems([move], pages, ids), []);
  assert.match(redirectProblems([{ ...move, lessonId: 61 }], pages, ids)[0], /lessonId 61 is not the id/);
  const saved = [
    { lessonId: 60, topicSlug: "java", completedAt: "2026-12-01" },
    { lessonId: 45, topicSlug: "java", completedAt: "2026-12-02" },
  ];
  const read = withMovedTopics(saved, [move]);
  assert.deepEqual(read.map((r) => r.topicSlug), ["java-concurrency", "java"]);
  assert.equal(read[0].completedAt, "2026-12-01", "other fields are kept");
  assert.equal(saved[0].topicSlug, "java", "the stored records are not changed in place");
});
