// Checks every external link in the lessons. A page that is gone (404, 410) or a domain that no longer resolves
// fails the run; anything else that isn't a success (rate limits, bot blocks, timeouts) is reported as a warning,
// because those are usually about the checker, not the link.
// It also checks every GitHub Action pinned to a commit with its version in a comment,
// "uses: owner/repo@<40-hex sha> # v1.2.3": the tag must still point at that commit, or the lesson teaches a pin
// that runs other code than it says. GITHUB_TOKEN, when set, avoids the API's anonymous rate limit.
// Run: node scripts/check-links.mjs
import { readFileSync, readdirSync, appendFileSync } from "node:fs";
import { join, resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const lessonsDir = join(root, "content/lessons");
const links = new Map(); // url -> lessons that use it
for (const topic of readdirSync(lessonsDir)) {
  for (const file of readdirSync(join(lessonsDir, topic))) {
    if (!file.endsWith(".md")) continue;
    const md = readFileSync(join(lessonsDir, topic, file), "utf8");
    // Markdown links; balanced parentheses inside the URL are allowed, as CommonMark allows them.
    for (const m of md.matchAll(/\]\((https?:\/\/(?:[^()\s]|\([^()\s]*\))+)\)/g)) {
      const url = m[1];
      if (/example\.(com|org)|localhost|127\.0\.0\.1/.test(url)) continue;
      links.set(url, [...(links.get(url) ?? []), `${topic}/${file.replace(/\.md$/, "")}`]);
    }
  }
}

async function check(url) {
  let last = "";
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch(url, {
        redirect: "follow",
        signal: AbortSignal.timeout(20_000),
        headers: { "user-agent": "Mozilla/5.0 (compatible; learn-link-check)", accept: "text/html,*/*" },
      });
      await res.body?.cancel();
      if (res.ok) return { ok: true };
      last = `HTTP ${res.status}`;
      if (res.status === 404 || res.status === 410) return { ok: false, hard: true, why: last };
    } catch (e) {
      last = e.cause?.code ?? e.name ?? String(e);
      if (last === "ENOTFOUND") return { ok: false, hard: true, why: "domain not found" };
    }
    await new Promise((r) => setTimeout(r, 2000 * (attempt + 1)));
  }
  return { ok: false, hard: false, why: last };
}

const urls = [...links.keys()];
const results = new Map();
let next = 0;
await Promise.all(Array.from({ length: 8 }, async () => {
  while (next < urls.length) {
    const url = urls[next++];
    results.set(url, await check(url));
  }
}));

// Pinned actions: "uses: owner/repo[/path]@sha # vX.Y.Z" must name the commit the tag points at.
const pins = new Map(); // "owner/repo@sha # tag" -> lessons
for (const topic of readdirSync(lessonsDir)) {
  for (const file of readdirSync(join(lessonsDir, topic))) {
    if (!file.endsWith(".md")) continue;
    const md = readFileSync(join(lessonsDir, topic, file), "utf8");
    for (const m of md.matchAll(/uses: ([\w.-]+\/[\w.-]+)(?:\/[\w./-]+)?@([0-9a-f]{40}) # (v\d[\w.-]*)/g)) {
      const key = `${m[1]}@${m[2]} # ${m[3]}`;
      pins.set(key, [...(pins.get(key) ?? []), `${topic}/${file.replace(/\.md$/, "")}`]);
    }
  }
}
for (const [key, where] of pins) {
  const [, repo, sha, tag] = key.match(/^(.+)@(\w+) # (.+)$/);
  const headers = { accept: "application/vnd.github+json", "user-agent": "learn-link-check" };
  if (process.env.GITHUB_TOKEN) headers.authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  const url = `https://github.com/${repo}/releases/tag/${tag}`;
  try {
    const res = await fetch(`https://api.github.com/repos/${repo}/commits/${tag}`, { headers, signal: AbortSignal.timeout(20_000) });
    const actual = res.ok ? (await res.json()).sha : null;
    links.set(url, where);
    urls.push(url);
    if (actual === sha) results.set(url, { ok: true });
    else if (res.status === 404 || (actual && actual !== sha)) {
      results.set(url, { ok: false, hard: true, why: actual ? `pin ${sha.slice(0, 12)} is not ${tag} (${actual.slice(0, 12)})` : `tag ${tag} not found` });
    } else results.set(url, { ok: false, hard: false, why: `GitHub API HTTP ${res.status}` });
  } catch (e) {
    links.set(url, where);
    urls.push(url);
    results.set(url, { ok: false, hard: false, why: e.name ?? String(e) });
  }
}

const broken = urls.filter((u) => results.get(u).hard);
const warned = urls.filter((u) => !results.get(u).ok && !results.get(u).hard);
const line = (u) => `${results.get(u).why}  ${u}  (${links.get(u).join(", ")})`;
console.log(`${urls.length} links: ${urls.length - broken.length - warned.length} ok, ${broken.length} broken, ${warned.length} warnings`);
for (const u of broken) console.log(`BROKEN  ${line(u)}`);
for (const u of warned) console.log(`WARN    ${line(u)}`);
if (process.env.GITHUB_STEP_SUMMARY) {
  appendFileSync(process.env.GITHUB_STEP_SUMMARY, `## Lesson links\n\n${urls.length} links, ${broken.length} broken, ${warned.length} warnings.\n\n` +
    broken.map((u) => `- **broken** ${line(u)}\n`).join("") + warned.map((u) => `- warning ${line(u)}\n`).join(""));
}
if (broken.length) process.exit(1);
