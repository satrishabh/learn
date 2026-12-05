// Checks that lessons' references to other lessons by step still point somewhere real. A lesson that says
// "see the Java Interviews track, step 9" or "Spring Boot, steps 5 to 7" breaks silently when a topic is renamed or
// shortened. Each "<topic name>[ track], step(s) <list>" or "<topic name> track (steps <list>" is matched against
// the catalog, where <list> is numbers and "N to M" ranges joined by commas and "and" ("steps 11, 12 and 18 to 21").
// A topic is named by its full name, a leading part of it ("Spring Interviews" for "Spring Interviews: Core, Boot,
// Batch and Cloud"), the part after its colon ("Core, Boot, Batch and Cloud") or its abbreviation in brackets
// ("LLMs"). Every step named must exist in that topic. Phrases that name no topic are ignored.
//   node scripts/check-references.mjs
import { readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const catalog = JSON.parse(readFileSync(join(root, "content/catalog.json"), "utf8"));
const topics = catalog.flatMap((c) => c.topics).map((t) => ({
  name: t.name.toLowerCase(),
  // Short forms used in prose: the subtitle after a colon, and an abbreviation in brackets at the end.
  aliases: [/:\s*(.+)$/, /\(([^)]+)\)$/].map((re) => t.name.toLowerCase().match(re)?.[1]).filter(Boolean),
  slug: t.slug,
  steps: new Set(t.lessons.map((l) => l.step)),
}));

function topicFor(phrase) {
  // Try the longest trailing run of words first: "read the Java Interviews" -> "java interviews".
  const words = phrase.toLowerCase().replace(/\btrack$/, "").trim().split(/\s+/);
  for (let i = 0; i < words.length; i++) {
    const candidate = words.slice(i).join(" ").replace(/^(the|in|see|read|from|and|or|with)\s+/, "");
    if (candidate.length < 3) continue;
    const exact = topics.find((t) => t.name === candidate || t.aliases.includes(candidate));
    if (exact) return exact;
    const prefix = topics.filter((t) => t.name.startsWith(candidate) && /^[\s:,]/.test(t.name.slice(candidate.length)));
    if (prefix.length === 1) return prefix[0];
  }
  return null;
}

const problems = [];
let checked = 0;
const lessonsDir = join(root, "content/lessons");
for (const dir of readdirSync(lessonsDir)) {
  for (const file of readdirSync(join(lessonsDir, dir))) {
    if (!file.endsWith(".md")) continue;
    const text = readFileSync(join(lessonsDir, dir, file), "utf8");
    for (const m of text.matchAll(/([A-Z][A-Za-z0-9&:'\s.,+-]{2,80}?)(?:(?:\strack)?,\s|\strack\s\()steps?\s(\d+(?:(?:,? and |, | to )\d+)*)/g)) {
      const topic = topicFor(m[1]);
      if (!topic) continue;
      checked++;
      const missing = [];
      for (const part of m[2].split(/,? and |, /)) {
        const [from, to = from] = part.split(" to ").map(Number);
        if (to < from) missing.push(part);
        for (let s = from; s <= to; s++) if (!topic.steps.has(s)) missing.push(s);
      }
      if (missing.length) problems.push(`${dir}/${file}: "${m[0].trim()}" — ${topic.slug} has no step ${missing.join(", ")}`);
    }
  }
}
// The app links to practice exercises by id and lists interview tracks by topic slug (src/pages): a renamed id or
// slug would quietly open the wrong exercise or drop a card, so both must exist in content/.
const practiceIds = new Set(JSON.parse(readFileSync(join(root, "content/practice.json"), "utf8")).map((p) => p.id));
const topicSlugs = new Set(topics.map((t) => t.slug));
let siteRefs = 0;
const pagesDir = join(root, "src/pages");
for (const file of readdirSync(pagesDir).filter((f) => f.endsWith(".tsx"))) {
  const src = readFileSync(join(pagesDir, file), "utf8");
  for (const m of src.matchAll(/question(?::\s*|=)"([a-z0-9-]+)"/g)) {
    siteRefs++;
    if (!practiceIds.has(m[1])) problems.push(`src/pages/${file}: practice exercise "${m[1]}" does not exist`);
  }
  // Interview prep cards: `const details = { "<topic-slug>": { icon, area, question, outcome }, ... }`.
  const details = src.match(/const details[^=]*=\s*\{([\s\S]*?)\n\};/);
  for (const m of details?.[1].matchAll(/^\s{2}"([a-z0-9-]+)":\s*\{/gm) ?? []) {
    siteRefs++;
    if (!topicSlugs.has(m[1])) problems.push(`src/pages/${file}: interview card for topic "${m[1]}", which does not exist`);
  }
}
console.log(`${checked} references to other lessons and ${siteRefs} app links to exercises and topics checked, ${problems.length} broken`);
for (const p of problems) console.log(`BROKEN ${p}`);
if (problems.length) process.exit(1);
