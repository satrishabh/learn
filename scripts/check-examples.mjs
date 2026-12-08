// Re-runs every lesson's worked example and checks that it still prints what the lesson says it prints.
//
//   node scripts/check-examples.mjs [--only <topic>/<lesson>,...] [--changed <git-ref>] [--list]
//
// For each lesson in content/catalog.json it takes, from the "## Worked example" section, the first runnable block
// (python, js/javascript, ts/typescript, go or java) and the first ```text block after it, runs the block, and
// compares stdout with the text line by line. content/examples.json says how to run lessons that need more than the
// language's standard library, which output varies between runs, and which examples can't run in CI and why.
// Nothing is skipped silently: a runnable block with no manifest entry must pass, and every skip carries a reason.
//
// Runtimes come from PATH (CI installs them with setup-* actions). PYTHON, NODE, GO, JAVA and JAVAC override.
import { readFileSync, writeFileSync, mkdirSync, rmSync, existsSync, createWriteStream } from "node:fs";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { runProject } from "./example-projects.mjs";

const root = resolve(import.meta.dirname, "..");
const catalog = JSON.parse(readFileSync(join(root, "content/catalog.json"), "utf8"));
const manifest = JSON.parse(readFileSync(join(root, "content/examples.json"), "utf8"));
const args = process.argv.slice(2);
const arg = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
const work = join(tmpdir(), "learn-examples");
const cacheDir = join(work, "_cache");
mkdirSync(cacheDir, { recursive: true });

const isWin = process.platform === "win32";
const bin = {
  python: process.env.PYTHON ?? (isWin ? "python" : "python3"),
  node: process.env.NODE ?? process.execPath,
  go: process.env.GO ?? "go",
  java: process.env.JAVA ?? "java",
  javac: process.env.JAVAC ?? "javac",
};

const LANG = { python: "python", js: "node", javascript: "node", mjs: "node", ts: "node", typescript: "node", go: "go", java: "java" };
const EXT = { python: "py", js: "mjs", javascript: "mjs", mjs: "mjs", ts: "ts", typescript: "ts", go: "go", java: "java" };

/** The worked example of a lesson: the runnable block, its file name and the expected output, or null. */
export function extract(md) {
  md = md.replace(/\r\n/g, "\n");
  const start = md.indexOf("\n## Worked example");
  if (start < 0) return null;
  const end = md.indexOf("\n## ", start + 5);
  const section = md.slice(start, end < 0 ? undefined : end);
  const block = section.match(/```(python|js|javascript|mjs|ts|typescript|go|java)\n([\s\S]*?)```/);
  if (!block) return null;
  const before = section.slice(0, block.index);
  const after = section.slice(block.index + block[0].length);
  const expected = after.match(/```text\n([\s\S]*?)```/)?.[1];
  const ext = EXT[block[1]];
  const named = [...before.matchAll(/`([\w.-]+\.(?:py|mjs|cjs|js|ts|go|java))`/g)].map((m) => m[1]).pop();
  const fits = { py: ["py"], mjs: ["mjs", "cjs", "js"], ts: ["ts"], go: ["go"], java: ["java"] }[ext];
  // A compact source file (Java 25, JEP 512) declares no class: javac names its implicit class after the file, so
  // the lesson must name the file (`Welcome.java`) before the block.
  const javaClass = block[1] === "java"
    ? block[2].match(/public\s+(?:final\s+)?(?:class|record|interface|enum)\s+(\w+)/)?.[1] ??
      (named?.endsWith(".java") ? named.slice(0, -".java".length) : undefined)
    : undefined;
  const file = javaClass ? `${javaClass}.java` : named && fits.includes(named.split(".").pop()) ? named : `main.${ext}`;
  return { lang: block[1], runner: LANG[block[1]], code: block[2], expected, file, javaClass };
}

/** Lines that may differ between runs: a manifest regex replaces the matching text with "<…>" on both sides. */
export function compare(expectedText, actualText, ignore = []) {
  const res = ignore.map((r) => new RegExp(r, "g"));
  const norm = (line) => res.reduce((l, re) => l.replace(re, "<…>"), line.replace(/\s+$/, ""));
  const exp = expectedText.replace(/\r\n/g, "\n").replace(/\n+$/, "").split("\n").map(norm);
  const act = actualText.replace(/\r\n/g, "\n").replace(/\n+$/, "").split("\n").map(norm);
  // A lesson can mark a line it can't predict, e.g. "unsafe <usually less than 800000, ...>": the text before the
  // placeholder must still match.
  const matches = (want, got) => {
    if (want === got) return true;
    const m = want.match(/^(.*?)<(?:varies|usually)\b[^>]*>$/);
    return !!m && got !== undefined && got.startsWith(m[1]);
  };
  if (exp.length !== act.length) return { ok: false, exp, act };
  return { ok: exp.every((l, i) => matches(l, act[i])), exp, act };
}

const sha = (data, algo) => createHash(algo).update(data).digest("hex");

/** fetch, retried on 429 (Maven Central rate-limits shared CI runners) and 5xx, with Retry-After or backoff. */
async function fetchRetrying(url, attempts = 5) {
  for (let i = 1; ; i++) {
    const res = await fetch(url);
    if (res.ok || i === attempts || !(res.status === 429 || res.status >= 500)) return res;
    await res.body?.cancel();
    const wait = Number(res.headers.get("retry-after")) || 2 ** i;
    await new Promise((r) => setTimeout(r, Math.min(wait, 60) * 1000));
  }
}

async function fetchVerified(url, checksumUrl, algo) {
  const res = await fetchRetrying(url);
  if (!res.ok) throw new Error(`download failed ${res.status}: ${url}`);
  const data = Buffer.from(await res.arrayBuffer());
  const want = (await (await fetchRetrying(checksumUrl)).text()).trim().split(/\s+/)[0];
  if (sha(data, algo) !== want) throw new Error(`checksum mismatch: ${url}`);
  return data;
}

/** Maven Central jar, verified against its .sha1, cached between lessons. */
async function mavenJar(coord) {
  const [group, artifact, version] = coord.split(":");
  const path = `${group.replace(/\./g, "/")}/${artifact}/${version}/${artifact}-${version}.jar`;
  const file = join(cacheDir, `${artifact}-${version}.jar`);
  if (!existsSync(file)) {
    const url = `https://repo1.maven.org/maven2/${path}`;
    writeFileSync(file, await fetchVerified(url, `${url}.sha1`, "sha1"));
  }
  return file;
}

/** A virtual environment per distinct set of pip requirements, so lessons with the same needs share it. */
function pythonFor(spec) {
  if (!spec?.pip?.length) return bin.python;
  const key = sha(JSON.stringify(spec.pip) + (spec.pipIndex ?? ""), "sha256").slice(0, 12);
  const venv = join(cacheDir, `venv-${key}`);
  const py = join(venv, isWin ? "Scripts/python.exe" : "bin/python");
  if (!existsSync(py)) {
    execFileSync(bin.python, ["-m", "venv", venv], { stdio: "inherit" });
    const extra = spec.pipIndex ? ["--extra-index-url", spec.pipIndex] : [];
    execFileSync(py, ["-m", "pip", "install", "--quiet", "--disable-pip-version-check", ...extra, ...spec.pip], { stdio: "inherit" });
  }
  return py;
}

function run(cmd, cmdArgs, cwd, env = {}) {
  const r = spawnSync(cmd, cmdArgs, {
    cwd, encoding: "utf8", timeout: 300_000, maxBuffer: 32 * 1024 * 1024,
    env: { ...process.env, PYTHONIOENCODING: "utf-8", PYTHONHASHSEED: "0", NO_COLOR: "1", ...env },
  });
  return { code: r.status, stdout: r.stdout ?? "", stderr: (r.stderr ?? "") + (r.error ? String(r.error) : "") };
}

async function check(key, ex, spec) {
  const dir = join(work, key.replace("/", "__"));
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, ex.file), ex.code);
  for (const [name, content] of Object.entries(spec.files ?? {})) writeFileSync(join(dir, name), content);
  let result;
  if (ex.runner === "python") {
    result = run(pythonFor(spec), [ex.file, ...(spec.args ?? [])], dir);
  } else if (ex.runner === "node") {
    if (spec.npm?.length) {
      writeFileSync(join(dir, "package.json"), JSON.stringify({ private: true, type: ex.file.endsWith(".cjs") ? "commonjs" : "module" }));
      // Windows can only start npm.cmd through a shell.
      const npmArgs = ["install", "--no-audit", "--no-fund", "--silent", ...spec.npm];
      const npm = isWin ? run("cmd.exe", ["/d", "/s", "/c", "npm", ...npmArgs], dir) : run("npm", npmArgs, dir);
      if (npm.code !== 0) return { ok: false, why: `npm install failed: ${npm.stderr.slice(0, 400)}` };
    }
    result = run(bin.node, [...(spec.nodeArgs ?? []), ex.file, ...(spec.args ?? [])], dir);
  } else if (ex.runner === "go") {
    const env = { GOFLAGS: "-mod=mod", GOTOOLCHAIN: "local" };
    run(bin.go, ["mod", "init", spec.goModule ?? "example.com/lesson"], dir, env);
    for (const mod of spec.goGet ?? []) {
      const g = run(bin.go, ["get", mod], dir, env);
      if (g.code !== 0) return { ok: false, why: `go get ${mod} failed: ${g.stderr.slice(0, 400)}` };
    }
    if (spec.goGet?.length) run(bin.go, ["mod", "tidy"], dir, env);
    const vet = run(bin.go, ["vet", "./..."], dir, env);
    if (vet.code !== 0) return { ok: false, why: `go vet: ${vet.stderr.slice(0, 600)}` };
    result = ex.file.endsWith("_test.go") ? run(bin.go, ["test", "-v", ...(spec.args ?? [])], dir, env) : run(bin.go, ["run", "."], dir, env);
  } else if (ex.runner === "java") {
    const jars = [];
    for (const coord of spec.maven ?? []) jars.push(await mavenJar(coord));
    const cp = [...jars, "out"].join(isWin ? ";" : ":");
    // Lessons are written for Java 25, the current LTS: the default is the JDK on PATH, compiled at release 25.
    // "jdk": N runs a lesson on another installed JDK, from JAVA_HOME_N_X64 (what actions/setup-java sets when it
    // installs several versions) or JAVA_HOME_N, at release N.
    const home = spec.jdk ? process.env[`JAVA_HOME_${spec.jdk}_X64`] ?? process.env[`JAVA_HOME_${spec.jdk}`] : undefined;
    if (spec.jdk && !home) return { ok: false, why: `needs JDK ${spec.jdk}: set JAVA_HOME_${spec.jdk}_X64 or JAVA_HOME_${spec.jdk}` };
    const javac = home ? join(home, "bin", "javac") : bin.javac;
    const java = home ? join(home, "bin", "java") : bin.java;
    const c = run(javac, ["--release", String(spec.jdk ?? 25), "-proc:none", "-d", "out", "-cp", cp, ex.file], dir);
    if (c.code !== 0) return { ok: false, why: `javac: ${(c.stderr + c.stdout).slice(0, 600)}` };
    result = run(java, ["-cp", cp, ...(spec.javaArgs ?? []), ex.javaClass, ...(spec.args ?? [])], dir);
  }
  const wantCode = spec.exitCode ?? 0;
  if (result.code !== wantCode) return { ok: false, why: `exit code ${result.code}, expected ${wantCode}\n${result.stderr.slice(-800)}` };
  const expected = (spec.dropExpected ?? []).reduce(
    (text, r) => text.split("\n").filter((l) => !new RegExp(r).test(l)).join("\n"), ex.expected ?? "");
  // "stderr": true for an example whose lesson shows what it writes to stderr after its normal output.
  const actual = spec.stderr ? result.stdout.replace(/\n*$/, "\n") + result.stderr : result.stdout;
  // "contains": [...] for training runs whose numbers move with the CPU (the lesson says so): the example must run
  // and print each of these, but its numbers aren't compared.
  if (spec.contains) {
    const out = actual.replace(/\r\n/g, "\n");
    const missing = spec.contains.filter((s) => !out.includes(s));
    return missing.length ? { ok: false, why: `output lacks: ${missing.join(" | ")}` } : { ok: true };
  }
  const cmp = compare(expected, actual, spec.ignore);
  if (!cmp.ok) {
    const at = cmp.exp.findIndex((l, i) => l !== cmp.act[i]);
    return { ok: false, why: `output differs at line ${at + 1}\n  expected: ${cmp.exp[at] ?? "(end)"}\n  actual:   ${cmp.act[at] ?? "(end)"}\n  (${cmp.exp.length} expected lines, ${cmp.act.length} actual)` };
  }
  return { ok: true };
}

async function main() {
  const lessons = catalog.flatMap((c) => c.topics.flatMap((t) => t.lessons.map((l) => `${t.slug}/${l.slug}`)));
  let selected = lessons;
  if (arg("--only")) selected = arg("--only").split(",");
  if (arg("--changed")) {
    // A new branch has no "before" commit (all zeros); then everything counts as changed.
    let diff = null;
    if (!/^0+$/.test(arg("--changed"))) {
      try {
        diff = execFileSync("git", ["diff", "--name-only", arg("--changed"), "HEAD", "--", "content/lessons", "content/examples.json", "scripts/check-examples.mjs", "scripts/example-projects.mjs", "scripts/example-projects"], { cwd: root, encoding: "utf8" });
      } catch { diff = null; }
    }
    if (diff !== null) {
      const files = diff.split("\n").filter(Boolean);
      const everything = files.some((f) => !f.startsWith("content/lessons/"));
      const changed = new Set(files.map((f) => f.replace(/^content\/lessons\//, "").replace(/\.md$/, "")));
      selected = everything ? lessons : lessons.filter((k) => changed.has(k));
    }
  }
  for (const key of Object.keys(manifest)) if (!lessons.includes(key)) throw new Error(`content/examples.json names an unknown lesson: ${key}`);

  const results = { pass: [], fail: [], skip: [], none: [] };
  for (const key of selected) {
    const md = readFileSync(join(root, "content/lessons", `${key}.md`), "utf8");
    const ex = extract(md);
    const spec = manifest[key] ?? {};
    if (spec.skip) { results.skip.push(`${key}: ${spec.skip}`); continue; }
    if (spec.project) {
      if (args.includes("--list")) { console.log(`${key}\tproject\t${spec.project.template ?? "files"}`); continue; }
      const t0 = Date.now();
      let r = await runProject(key, md, spec.project, work);
      if (r.ok === null) {
        if (spec.contains) {
          const out = r.actual.replace(/\r\n/g, "\n");
          const missing = spec.contains.filter((s) => !out.includes(s));
          r = missing.length ? { ok: false, why: `output lacks: ${missing.join(" | ")}` } : { ok: true };
        } else if (r.expected === undefined) {
          r = { ok: false, why: "no text block to compare with: add one to the lesson, or \"contains\" to examples.json" };
        } else {
          const cmp = compare(r.expected, r.actual, spec.ignore);
          const at = cmp.exp.findIndex((l, i) => l !== cmp.act[i]);
          r = cmp.ok ? { ok: true } : { ok: false, why: `output differs at line ${at + 1}\n  expected: ${cmp.exp[at] ?? "(end)"}\n  actual:   ${cmp.act[at] ?? "(end)"}\n  (${cmp.exp.length} expected lines, ${cmp.act.length} actual)` };
        }
      }
      const secs = ((Date.now() - t0) / 1000).toFixed(1);
      if (r.ok) { results.pass.push(key); console.log(`PASS ${key} (project, ${secs}s)`); }
      else { results.fail.push(`${key}: ${r.why}`); console.log(`FAIL ${key} (project, ${secs}s)\n  ${r.why.replace(/\n/g, "\n  ")}`); }
      continue;
    }
    if (!ex) { results.none.push(key); continue; }
    if (args.includes("--list")) { console.log(`${key}\t${ex.lang}\t${ex.file}`); continue; }
    // Code with no output block is a walkthrough (it needs a service, a cluster or an account): nothing to compare.
    if (ex.expected === undefined) { results.none.push(key); continue; }
    const t0 = Date.now();
    let r;
    try { r = await check(key, ex, spec); } catch (e) { r = { ok: false, why: String(e.message ?? e) }; }
    const secs = ((Date.now() - t0) / 1000).toFixed(1);
    if (r.ok) { results.pass.push(key); console.log(`PASS ${key} (${ex.lang}, ${secs}s)`); }
    else { results.fail.push(`${key}: ${r.why}`); console.log(`FAIL ${key} (${ex.lang}, ${secs}s)\n  ${r.why.replace(/\n/g, "\n  ")}`); }
  }
  if (args.includes("--list")) return;
  console.log(`\n${results.pass.length} passed, ${results.fail.length} failed, ${results.skip.length} skipped with a reason, ${results.none.length} without a runnable example (no code, or a walkthrough with no output to compare)`);
  for (const s of results.skip) console.log(`  skip ${s}`);
  const summary = process.env.GITHUB_STEP_SUMMARY;
  if (summary) {
    const out = createWriteStream(summary, { flags: "a" });
    out.write(`## Lesson examples\n\n${results.pass.length} passed, ${results.fail.length} failed, ${results.skip.length} skipped, ${results.none.length} have no runnable example.\n\n`);
    for (const f of results.fail) out.write(`- **FAIL** ${f.split("\n")[0]}\n`);
    for (const s of results.skip) out.write(`- skip ${s}\n`);
    out.end();
  }
  if (results.fail.length) process.exit(1);
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(import.meta.filename)) await main();
