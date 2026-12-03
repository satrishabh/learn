// Lints the configuration in lessons that can't run in CI (no Docker daemon to deploy, no cluster, no cloud), so a
// Dockerfile, manifest, workflow or Terraform block in a lesson at least stays valid:
//   ```dockerfile                      -> hadolint (errors only; style warnings are the lesson's call)
//   ```yaml with apiVersion and kind   -> kubeconform -strict (Kubernetes schemas; CRDs are skipped)
//   ```yaml with on: and jobs:         -> actionlint (GitHub Actions)
//   ```hcl                             -> terraform fmt -check (syntax and canonical formatting)
//   ```json                            -> JSON.parse
// Blocks with template syntax ({{ ... }} or ${{ ... }} outside workflows) or "..." placeholders are fragments, not
// files, and are skipped. content/examples.json can skip a block: "configSkip": { "<n>": "reason" }, where n counts
// every fenced block in the lesson from 1.
//
// Tools come from PATH, or from HADOLINT, KUBECONFORM, ACTIONLINT and TERRAFORM (each may be a full command).
//   node scripts/check-configs.mjs [--only <topic>/<lesson>,...]
import { readFileSync, writeFileSync, mkdirSync, rmSync, appendFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";

const root = resolve(import.meta.dirname, "..");
const catalog = JSON.parse(readFileSync(join(root, "content/catalog.json"), "utf8"));
const manifest = JSON.parse(readFileSync(join(root, "content/examples.json"), "utf8"));
const only = process.argv.includes("--only") ? process.argv[process.argv.indexOf("--only") + 1].split(",") : null;
const work = join(tmpdir(), "learn-configs");
rmSync(work, { recursive: true, force: true });
mkdirSync(work, { recursive: true });

const tool = (name, fallback) => (process.env[name] ?? fallback);
const run = (command, file) => {
  // A tool is either a binary on PATH or a full command line from the environment (e.g. "docker run ...").
  const parts = command.split(" ");
  const r = spawnSync(parts[0], [...parts.slice(1), file], { encoding: "utf8", timeout: 120_000 });
  return { code: r.status, out: `${r.stdout ?? ""}${r.stderr ?? ""}${r.error ? String(r.error) : ""}`.trim() };
};

function classify(lang, code) {
  if (/^\s*\.\.\.\s*$/m.test(code) || /<[A-Z_-]+>|<your-/.test(code)) return null; // a fragment with placeholders
  if (lang === "dockerfile") return /^FROM /m.test(code) ? "dockerfile" : null; // one instruction is a fragment
  if (lang === "hcl") return "hcl";
  if (lang === "json") return "json";
  if (lang === "yaml" || lang === "yml") {
    if (/^on:/m.test(code) && /^jobs:/m.test(code)) return "workflow";
    if (/\{\{/.test(code)) return null; // a Helm template
    if (/^\s*apiVersion:/m.test(code) && /^\s*kind:/m.test(code)) return "k8s";
  }
  return null;
}

// KUBECTL set (CI starts a kind cluster): manifests also go to a real API server with --dry-run=server, which runs
// the server's own validation and admission. Namespaces they name are created first. A kind the cluster doesn't
// know (a CRD such as an Argo Rollout) is reported, not failed: kubeconform skips it too.
const crdOnly = [];
function serverDryRun(f) {
  const kubectl = process.env.KUBECTL;
  const yaml = readFileSync(f, "utf8");
  for (const ns of new Set([...yaml.matchAll(/^\s*namespace:\s*["']?([a-z0-9-]+)/gm)].map((m) => m[1]))) {
    spawnSync(kubectl, ["create", "namespace", ns], { encoding: "utf8" }); // AlreadyExists is fine
  }
  const r = spawnSync(kubectl, ["apply", "--dry-run=server", "-f", f], { encoding: "utf8", timeout: 60_000 });
  const out = `${r.stdout ?? ""}${r.stderr ?? ""}`.trim();
  if (r.status !== 0 && /no matches for kind|ensure CRDs are installed/.test(out) && !/Invalid|invalid|unknown field/.test(out)) {
    crdOnly.push(f);
    return { code: 0, out };
  }
  return { code: r.status, out };
}

const checks = {
  dockerfile: (f) => run(tool("HADOLINT", "hadolint --failure-threshold error"), f),
  k8s: (f) => {
    const offline = run(tool("KUBECONFORM", "kubeconform -strict -ignore-missing-schemas -summary"), f);
    return offline.code !== 0 || !process.env.KUBECTL ? offline : serverDryRun(f);
  },
  workflow: (f) => run(tool("ACTIONLINT", "actionlint"), f),
  hcl: (f) => run(tool("TERRAFORM", "terraform") + " fmt -check -diff", f),
  json: (f) => { try { JSON.parse(readFileSync(f, "utf8")); return { code: 0, out: "" }; } catch (e) { return { code: 1, out: e.message }; } },
};
const ext = { dockerfile: "Dockerfile", k8s: "manifest.yaml", workflow: "workflow.yml", hcl: "main.tf", json: "data.json" };

const results = { pass: 0, fail: [], skipped: [] };
for (const cat of catalog) for (const t of cat.topics) for (const l of t.lessons) {
  const key = `${t.slug}/${l.slug}`;
  if (only && !only.includes(key)) continue;
  const md = readFileSync(join(root, "content/lessons", `${key}.md`), "utf8").replace(/\r\n/g, "\n");
  const skip = manifest[key]?.configSkip ?? {};
  let n = 0;
  for (const m of md.matchAll(/```(\w*)\n([\s\S]*?)```/g)) {
    n++;
    const kind = classify(m[1], m[2]);
    if (!kind) continue;
    if (skip[n]) { results.skipped.push(`${key} block ${n}: ${skip[n]}`); continue; }
    const dir = join(work, `${key.replace("/", "__")}-${n}`);
    // actionlint only checks files under .github/workflows.
    const file = kind === "workflow" ? join(dir, ".github/workflows", ext[kind]) : join(dir, ext[kind]);
    mkdirSync(resolve(file, ".."), { recursive: true });
    writeFileSync(file, m[2]);
    const r = checks[kind](file);
    if (r.code === 0) results.pass++;
    else {
      results.fail.push(`${key} block ${n} (${kind})`);
      console.log(`FAIL ${key} block ${n} (${kind})\n  ${r.out.replace(/\n/g, "\n  ").slice(0, 1500)}`);
    }
  }
}
console.log(`\n${results.pass} config blocks valid, ${results.fail.length} invalid, ${results.skipped.length} skipped with a reason`);
if (process.env.KUBECTL) console.log(`Kubernetes manifests were also applied with --dry-run=server; ${crdOnly.length} use a CRD the test cluster doesn't have`);
for (const s of results.skipped) console.log(`  skip ${s}`);
if (process.env.GITHUB_STEP_SUMMARY) {
  appendFileSync(process.env.GITHUB_STEP_SUMMARY, `## Lesson config\n\n${results.pass} valid, ${results.fail.length} invalid, ${results.skipped.length} skipped.\n\n` +
    results.fail.map((f) => `- **invalid** ${f}\n`).join("") + results.skipped.map((s) => `- skip ${s}\n`).join(""));
}
if (results.fail.length) process.exit(1);
