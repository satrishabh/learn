// Prints, as Markdown, the version baseline every lesson states (its "**Baseline:**" line), grouped by topic, plus
// the versions CI pins for running examples. The quarterly review workflow posts it as an issue; run it locally to
// see what to check: node scripts/list-baselines.mjs
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const catalog = JSON.parse(readFileSync(join(root, "content/catalog.json"), "utf8"));
const out = [];
let missing = 0;
for (const cat of catalog) for (const t of cat.topics) {
  const rows = [];
  for (const l of t.lessons) {
    const md = readFileSync(join(root, "content/lessons", t.slug, `${l.slug}.md`), "utf8");
    const line = md.split("\n").find((x) => x.includes("**Baseline:**"));
    const baseline = line?.replace(/^.*\*\*Baseline:\*\*\s*/, "").replace(/\s*\*\*Prerequisites:\*\*.*$/, "").trim();
    if (!baseline) missing++;
    rows.push(`| ${l.title.replace(/\|/g, "\\|")} | ${baseline ? baseline.replace(/\|/g, "\\|") : "_none stated_"} |`);
  }
  out.push(`### ${t.name}\n\n| Lesson | Baseline |\n|---|---|\n${rows.join("\n")}\n`);
}

const examples = JSON.parse(readFileSync(join(root, "content/examples.json"), "utf8"));
const pins = new Set();
for (const spec of Object.values(examples)) {
  for (const p of [...(spec.pip ?? []), ...(spec.npm ?? []), ...(spec.goGet ?? []), ...(spec.maven ?? []), ...(spec.project?.npm ?? []), ...(spec.project?.deps ?? [])]) pins.add(p);
}
const workflow = readFileSync(join(root, ".github/workflows/examples.yml"), "utf8");
const runtimes = [...workflow.matchAll(/(node|python|go|java)-version: "([^"]+)"/g)].map((m) => `${m[1]} ${m[2]}`);
const tools = [...workflow.matchAll(/releases\/download\/(v[\d.]+)\/([a-z]+)|terraform\/([\d.]+)\//g)].filter((m) => m[3] || !/checksum/i.test(m[2])).map((m) => m[3] ? `terraform ${m[3]}` : `${m[2]} ${m[1]}`);

console.log(`Each quarter, check that the versions lessons are written against are still current. For each outdated one:
update the lesson, re-run its worked example (\`node scripts/check-examples.mjs --only <topic>/<lesson>\`), and update its
pins in \`content/examples.json\`. ${missing} lessons state no baseline.

## Versions CI runs examples on

- Runtimes: ${[...new Set(runtimes)].join(", ")}
- Linters: ${[...new Set(tools)].join(", ")}
- Packages: ${[...pins].sort().map((p) => `\`${p}\``).join(", ")}
- Spring Boot in \`scripts/example-projects/spring-boot/pom.xml\`; NestJS in \`scripts/example-projects/nest/package.json\`

## Lesson baselines

${out.join("\n")}`);
