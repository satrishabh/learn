#!/usr/bin/env node
// Builds the static site's data from content/ (the source of truth, edited through git):
//   public/data/<API path>.json  the same JSON the content API served, at paths mirroring its URLs
//                                (categories, paths, practice, reels, topics/<t>, topics/<t>/lessons/<l>,
//                                topics/<t>/lessons/<l>/quick-check) plus search.json for in-browser search
//                                and redirects.json (content/redirects.json, checked by scripts/redirects.mjs)
//   public/sitemap.xml           every page, topic and lesson
// It mirrors services/content-service (ContentService ordering and previous/next, SearchText.plain, the
// QuickChecks shuffle) and fails on invalid content, naming the file and field.
// Usage: node scripts/build-content.mjs [--out <dir>]   (SITE_URL sets the sitemap's host)
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { redirectProblems } from "./redirects.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const CONTENT = join(root, "content");
const outArg = process.argv.indexOf("--out");
const OUT = outArg > 0 ? process.argv[outArg + 1] : join(root, "public", "data");
const SITE_URL = (process.env.SITE_URL || "https://learn.sarvaikam.com").replace(/\/$/, "");
const STAGES = ["STARTER", "INTERMEDIATE", "ADVANCED", "DEEP_DIVE"];
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const problems = [];
const problem = (where, message) => problems.push(`${where}: ${message}`);
const readJson = (file) => {
  try { return JSON.parse(readFileSync(join(CONTENT, file), "utf8").replace(/^﻿/, "")); }
  catch (e) { console.error(`build-content: content/${file}: ${e.message}`); process.exit(1); }
};

// ---------------------------------------------------------------- read and validate content/
const catalog = readJson("catalog.json");
const paths = readJson("paths.json");
const practice = readJson("practice.json");
const quickChecks = readJson("quick-checks.json");
const reels = existsSync(join(CONTENT, "reels.json")) ? readJson("reels.json") : [];
const redirects = existsSync(join(CONTENT, "redirects.json")) ? readJson("redirects.json") : [];

const ids = { category: new Set(), topic: new Set(), lesson: new Set() };
const topicSlugs = new Set();
for (const [ci, c] of catalog.entries()) {
  const at = `catalog.json categories[${ci}] (${c.slug})`;
  if (!Number.isInteger(c.id) || ids.category.has(c.id)) problem(at, "id must be a unique integer");
  ids.category.add(c.id);
  if (!SLUG.test(c.slug ?? "")) problem(at, "slug must be lowercase-with-dashes");
  for (const f of ["name", "description"]) if (typeof c[f] !== "string") problem(at, `${f} is required`);
  if (c.icon !== null && typeof c.icon !== "string") problem(at, "icon must be text or null");
  for (const [ti, t] of (c.topics ?? []).entries()) {
    const tat = `catalog.json ${c.slug}.topics[${ti}] (${t.slug})`;
    if (!Number.isInteger(t.id) || ids.topic.has(t.id)) problem(tat, "id must be a unique integer");
    ids.topic.add(t.id);
    if (!SLUG.test(t.slug ?? "") || topicSlugs.has(t.slug)) problem(tat, "slug must be unique and lowercase-with-dashes");
    topicSlugs.add(t.slug);
    for (const f of ["name", "summary", "level"]) if (typeof t[f] !== "string") problem(tat, `${f} is required`);
    const lessonSlugs = new Set();
    for (const [li, l] of (t.lessons ?? []).entries()) {
      const lat = `catalog.json ${t.slug}.lessons[${li}] (${l.slug})`;
      if (!Number.isInteger(l.id) || ids.lesson.has(l.id)) problem(lat, "id must be a unique integer (never reuse one: progress is stored by id)");
      ids.lesson.add(l.id);
      if (!SLUG.test(l.slug ?? "") || lessonSlugs.has(l.slug)) problem(lat, "slug must be unique in its topic and lowercase-with-dashes");
      lessonSlugs.add(l.slug);
      if (typeof l.title !== "string" || !l.title.trim()) problem(lat, "title is required");
      if (!Number.isInteger(l.step) || l.step < 1) problem(lat, "step must be a positive integer");
      if (!STAGES.includes(l.stage)) problem(lat, `stage must be one of ${STAGES.join(", ")}`);
      const file = join(CONTENT, "lessons", t.slug, `${l.slug}.md`);
      if (!existsSync(file)) problem(lat, `missing content/lessons/${t.slug}/${l.slug}.md`);
      else l.body = readFileSync(file, "utf8").replace(/^﻿/, "");
    }
  }
}
for (const [key, questions] of Object.entries(quickChecks)) {
  const [t, l] = key.split("/");
  const topic = catalog.flatMap((c) => c.topics).find((x) => x.slug === t);
  if (!topic?.lessons.some((x) => x.slug === l)) problem(`quick-checks.json "${key}"`, "no such lesson");
  for (const q of questions)
    if (!Array.isArray(q.options) || !Number.isInteger(q.answer) || q.answer < 0 || q.answer >= q.options.length)
      problem(`quick-checks.json "${key}"`, `bad answer index: ${q.question}`);
}
// Every path names the goal it serves; onboarding groups paths by goal so a newcomer picks one of a few goals,
// not one of every path at once (Hick's law).
for (const p of paths) if (typeof p.goal !== "string" || !p.goal.trim()) problem(`paths.json ${p.slug}`, "missing goal");
for (const p of paths) for (const slug of p.topics ?? [])
  if (!topicSlugs.has(slug)) problem(`paths.json ${p.slug}`, `unknown topic "${slug}"`);
const livePages = new Set(catalog.flatMap((c) => c.topics.flatMap((t) => [`/topics/${t.slug}`, ...t.lessons.map((l) => `/topics/${t.slug}/${l.slug}`)])));
const liveLessonIds = new Map(catalog.flatMap((c) => c.topics.flatMap((t) => t.lessons.map((l) => [`/topics/${t.slug}/${l.slug}`, l.id]))));
for (const message of redirectProblems(redirects, livePages, liveLessonIds)) problem("redirects.json", message);
if (problems.length) {
  console.error(`build-content: ${problems.length} problem(s) in content/:\n  ${problems.join("\n  ")}`);
  process.exit(1);
}

// ---------------------------------------------------------------- the content API's views
const rank = (stage) => { const i = STAGES.indexOf(stage); return i < 0 ? 4 : i; };
const ordered = (t) => [...t.lessons].sort((a, b) => rank(a.stage) - rank(b.stage) || a.step - b.step || a.id - b.id);
const summary = (l) => ({ id: l.id, slug: l.slug, title: l.title, stepNumber: l.step, exclusive: !!l.exclusive, stage: l.stage });
const topicSummary = (c, t) => ({ id: t.id, slug: t.slug, name: t.name, summary: t.summary, level: t.level, categorySlug: c.slug, lessonCount: t.lessons.length });

/** SearchText.plain: words stay, markup and URLs go, code is kept. */
function plain(md) {
  return md.replace(/!\[([^\]]*)]\([^)]*\)/g, "$1").replace(/\[([^\]]*)]\([^)]*\)/g, "$1")
    .replace(/<[^>]{1,200}>/g, " ").replace(/https?:\/\/\S+/g, " ")
    .replace(/^\s*(```|~~~)\S*\s*$/gm, " ").replace(/^\s*\|?\s*:?-{3,}.*$/gm, " ")
    .replace(/^\s{0,3}(#{1,6}\s+|>\s?|[-*+]\s+|\d+[.)]\s+)/gm, "").replace(/[*_`|~]+/g, " ")
    .replace(/\s+/g, " ").trim().slice(0, 200_000);
}

/** QuickChecks.shuffled: Collections.shuffle(order, new Random(question.hashCode())), so the server and the site agree. */
function javaHash(s) { let h = 0; for (let i = 0; i < s.length; i++) h = (Math.imul(31, h) + s.charCodeAt(i)) | 0; return h; }
function javaRandom(seed) {
  const MASK = (1n << 48n) - 1n;
  let state = (BigInt(seed) ^ 0x5DEECE66Dn) & MASK;
  const next = (bits) => { state = (state * 0x5DEECE66Dn + 0xBn) & MASK; return Number(BigInt.asIntN(32, state >> BigInt(48 - bits))); };
  return {
    nextInt(bound) {
      if ((bound & -bound) === bound) return Number((BigInt(bound) * BigInt(next(31))) >> 31n);
      let bits, val;
      do { bits = next(31); val = bits % bound; } while (bits - val + (bound - 1) > 0x7fffffff || bits - val + (bound - 1) < 0);
      return val;
    },
  };
}
function shuffled(q) {
  const order = q.options.map((_, i) => i);
  const rnd = javaRandom(javaHash(q.question));
  for (let i = order.length; i > 1; i--) { const j = rnd.nextInt(i); [order[i - 1], order[j]] = [order[j], order[i - 1]]; }
  return { question: q.question, options: order.map((i) => q.options[i]), answer: order.indexOf(q.answer), explain: q.explain };
}

// ---------------------------------------------------------------- write public/data
rmSync(OUT, { recursive: true, force: true });
let files = 0;
const write = (path, value) => {
  const file = join(OUT, `${path}.json`);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify(value));
  files++;
};

write("categories", catalog.map((c) => ({ id: c.id, slug: c.slug, name: c.name, description: c.description, icon: c.icon, topics: c.topics.map((t) => topicSummary(c, t)) })));
write("paths", [...paths].sort((a, b) => a.priority - b.priority));
write("practice", practice);
write("reels", reels.filter((r) => r.published !== false));
const search = [];
const pages = ["/", "/paths", "/interview-prep", "/practice", "/skills", "/reels", "/privacy", "/terms", "/contact"];
for (const c of catalog) for (const t of c.topics) {
  const all = ordered(t);
  write(`topics/${t.slug}`, { id: t.id, slug: t.slug, name: t.name, summary: t.summary, level: t.level, categorySlug: c.slug, categoryName: c.name, lessons: all.map(summary) });
  pages.push(`/topics/${t.slug}`);
  all.forEach((l, i) => {
    write(`topics/${t.slug}/lessons/${l.slug}`, {
      ...summary(l), contentMd: l.body, topicSlug: t.slug, topicName: t.name, totalSteps: all.length,
      previous: i > 0 ? summary(all[i - 1]) : null, next: i < all.length - 1 ? summary(all[i + 1]) : null,
    });
    const checks = quickChecks[`${t.slug}/${l.slug}`];
    if (checks?.length) write(`topics/${t.slug}/lessons/${l.slug}/quick-check`, checks.map(shuffled));
    search.push({ id: l.id, slug: l.slug, title: l.title, topicSlug: t.slug, topicName: t.name, exclusive: !!l.exclusive, stage: l.stage, text: plain(l.body) });
    pages.push(`/topics/${t.slug}/${l.slug}`);
  });
}
write("search", search);
write("pages", pages);
// Old paths of moved lessons: build-pages.mjs gives each one a page that sends readers on. Not in the sitemap.
write("redirects", redirects);

// ---------------------------------------------------------------- sitemap (next to data/, in public/)
const xml = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
writeFileSync(join(OUT, "..", "sitemap.xml"),
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
  pages.map((p) => `  <url><loc>${xml(SITE_URL + p)}</loc></url>`).join("\n") + "\n</urlset>\n");

console.log(`build-content: ${catalog.length} categories, ${topicSlugs.size} topics, ${search.length} lessons, ` +
  `${Object.keys(quickChecks).length} quick checks, ${practice.length} practice questions -> ${files} files, ${pages.length} sitemap URLs`);
