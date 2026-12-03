// Deploys the Kubernetes lessons' manifests to a throwaway cluster (CI starts kind) and checks they behave as the
// lesson says: workloads become ready, or a fault lesson fails the way it describes. Manifests that need a cloud
// (an AWS StorageClass) or an image nobody can pull stay with check-configs.mjs, which validates them only.
//
// content/examples.json, per lesson: "kubeApply": [{ "block": <n>, "before": <n>, "expect": "ready" | "image-pull-error" }]
//   block   the fenced block (counting every block in the lesson from 1) holding the manifest
//   before  optional: a bash block from the same lesson to run first (e.g. its kubectl create configmap commands)
//   expect  "ready": every Deployment and StatefulSet rolls out and every Pod is Ready, within 3 minutes;
//           "image-pull-error": a container is stuck in ErrImagePull or ImagePullBackOff (a lesson's deliberate fault)
// Each entry runs in its own namespace, unless the manifest creates and names its own; everything is deleted after.
//   KUBECTL=kubectl node scripts/check-kube-apply.mjs
import { readFileSync, writeFileSync, mkdirSync, appendFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";

const root = resolve(import.meta.dirname, "..");
const manifest = JSON.parse(readFileSync(join(root, "content/examples.json"), "utf8"));
const kubectl = process.env.KUBECTL ?? "kubectl";
const bash = process.env.BASH ?? "bash";
const work = join(tmpdir(), "learn-kube");
mkdirSync(work, { recursive: true });

const k = (args, timeout = 240_000) => {
  const r = spawnSync(kubectl, args, { encoding: "utf8", timeout });
  return { code: r.status, out: `${r.stdout ?? ""}${r.stderr ?? ""}`.trim() };
};
const blocks = (md) => [...md.replace(/\r\n/g, "\n").matchAll(/```(\w*)\n([\s\S]*?)```/g)].map((m) => ({ lang: m[1], code: m[2] }));
const objects = (yaml) => yaml.split(/^---\s*$/m).map((doc) => ({
  kind: doc.match(/^kind:\s*(\S+)/m)?.[1],
  name: doc.match(/^metadata:\s*\n(?:\s+.*\n)*?\s+name:\s*["']?([\w.-]+)/m)?.[1],
})).filter((o) => o.kind && o.name);

const results = { pass: [], fail: [] };
for (const [key, spec] of Object.entries(manifest)) {
  for (const entry of spec.kubeApply ?? []) {
    const label = `${key} block ${entry.block}`;
    const all = blocks(readFileSync(join(root, "content/lessons", `${key}.md`), "utf8"));
    const yaml = all[entry.block - 1]?.code;
    if (!yaml) { results.fail.push(`${label}: no such block`); continue; }
    const file = join(work, `${key.replace("/", "__")}-${entry.block}.yaml`);
    writeFileSync(file, yaml);
    const ownNamespace = /^kind:\s*Namespace\b/m.test(yaml) || /^\s+namespace:/m.test(yaml);
    const ns = `lesson-${key.replace(/[^a-z0-9]+/g, "-")}`.slice(0, 60).replace(/-+$/, "");
    let why = null;
    try {
      if (!ownNamespace) {
        k(["create", "namespace", ns]);
        k(["config", "set-context", "--current", `--namespace=${ns}`]);
      }
      if (entry.before) {
        const r = spawnSync(bash, ["-c", all[entry.before - 1].code], { encoding: "utf8", timeout: 120_000 });
        if (r.status !== 0) throw new Error(`block ${entry.before} failed: ${r.stdout}${r.stderr}`);
      }
      const applied = k(["apply", "-f", file]);
      if (applied.code !== 0) throw new Error(`apply failed: ${applied.out}`);
      if (entry.expect === "image-pull-error") {
        let reasons = "";
        for (let i = 0; i < 60 && !/ErrImagePull|ImagePullBackOff/.test(reasons); i++) {
          reasons = k(["get", "pods", "-A", "-o", "jsonpath={.items[*].status.containerStatuses[*].state.waiting.reason}"]).out;
          if (!/ErrImagePull|ImagePullBackOff/.test(reasons)) spawnSync(process.platform === "win32" ? "timeout" : "sleep", ["2"]);
        }
        if (!/ErrImagePull|ImagePullBackOff/.test(reasons)) throw new Error(`expected an image pull error, saw: ${reasons || "nothing"}`);
      } else {
        const nsArgs = ownNamespace ? ["-n", yaml.match(/^\s+namespace:\s*["']?([\w-]+)/m)?.[1] ?? "default"] : [];
        for (const o of objects(yaml)) {
          const ref = `${o.kind.toLowerCase()}/${o.name}`;
          const r = ["Deployment", "StatefulSet", "DaemonSet"].includes(o.kind)
            ? k(["rollout", "status", ref, "--timeout=180s", ...nsArgs])
            : o.kind === "Pod" ? k(["wait", "--for=condition=Ready", ref, "--timeout=180s", ...nsArgs]) : { code: 0 };
          if (r.code !== 0) throw new Error(`${ref} not ready: ${r.out}\n${k(["describe", ref, ...nsArgs]).out.slice(-1500)}`);
        }
      }
    } catch (e) {
      why = String(e.message ?? e);
    } finally {
      if (ownNamespace) k(["delete", "-f", file, "--wait=false", "--ignore-not-found"]);
      else { k(["config", "set-context", "--current", "--namespace=default"]); k(["delete", "namespace", ns, "--wait=false"]); }
    }
    if (why) { results.fail.push(`${label}: ${why.split("\n")[0]}`); console.log(`FAIL ${label}\n  ${why.replace(/\n/g, "\n  ").slice(0, 2500)}`); }
    else { results.pass.push(label); console.log(`PASS ${label} (${entry.expect ?? "ready"})`); }
  }
}
console.log(`\n${results.pass.length} manifests deployed and behaved as their lessons say, ${results.fail.length} did not`);
if (process.env.GITHUB_STEP_SUMMARY) {
  appendFileSync(process.env.GITHUB_STEP_SUMMARY, `## Kubernetes lessons on a real cluster\n\n${results.pass.length} behaved as described, ${results.fail.length} did not.\n\n` +
    results.fail.map((f) => `- **FAIL** ${f}\n`).join(""));
}
if (results.fail.length) process.exit(1);
