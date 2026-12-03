// Checks that lessons' references to other lessons by step still point somewhere real. A lesson that says
// "see the Java Interviews track, step 9" or "Spring Boot, steps 5 to 7" breaks silently when a topic is renamed or
// shortened. Each "<topic name>[ track], step(s) N[ to|and M]" is matched against the catalog: the topic's full name,
// or a leading part of it ("Spring Interviews" for "Spring Interviews: Core, Boot, Batch and Cloud"), and every step
// named must exist in that topic. Phrases that name no topic are ignored.
//   node scripts/check-references.mjs
import { readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const catalog = JSON.parse(readFileSync(join(root, "content/catalog.json"), "utf8"));
const topics = catalog.flatMap((c) => c.topics).map((t) => ({
  name: t.name.toLowerCase(),
  slug: t.slug,
  steps: new Set(t.lessons.map((l) => l.step)),
}));

function topicFor(phrase) {
  // Try the longest trailing run of words first: "read the Java Interviews" -> "java interviews".
  const words = phrase.toLowerCase().replace(/\btrack$/, "").trim().split(/\s+/);
  for (let i = 0; i < words.length; i++) {
    const candidate = words.slice(i).join(" ").replace(/^(the|in|see|read|from|and|or|with)\s+/, "");
    if (candidate.length < 3) continue;
    const exact = topics.find((t) => t.name === candidate);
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
    for (const m of text.matchAll(/([A-Z][A-Za-z0-9&:' .+-]{2,80}?)(?: track)?, steps? (\d+)(?: (?:to|and) (\d+))?/g)) {
      const topic = topicFor(m[1]);
      if (!topic) continue;
      checked++;
      const from = Number(m[2]);
      const to = Number(m[3] ?? m[2]);
      const missing = [];
      for (let s = from; s <= to; s++) if (!topic.steps.has(s)) missing.push(s);
      if (missing.length || to < from) problems.push(`${dir}/${file}: "${m[0].trim()}" — ${topic.slug} has no step ${missing.join(", ") || `${from} to ${to}`}`);
    }
  }
}
console.log(`${checked} references to other lessons checked, ${problems.length} broken`);
for (const p of problems) console.log(`BROKEN ${p}`);
if (problems.length) process.exit(1);
