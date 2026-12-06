// Project mode for scripts/check-examples.mjs: worked examples that are more than one file (a Spring Boot or NestJS
// project, a test next to its code, a server called with curl).
//
// content/examples.json, under "project":
//   template   "spring-boot" | "nest" | none. The scaffold a generator would create; the lesson supplies the rest.
//   name       the project name (Spring: artifact, and the package com.example.<name>)
//   starters   Spring Boot starters, e.g. ["webmvc", "validation"]; each also brings its -test starter, unless
//              testStarters lists them (not every starter has one, e.g. aspectj)
//   deps       extra Maven dependencies, "group:artifact:version" (no version: Spring Boot manages it)
//   app        false when the lesson writes its own @SpringBootApplication class; appAnnotations adds to ours
//   npm        extra npm packages for the "nest" template
//   files      { "<n>": "<path>" }: the n-th code block of the worked example (text blocks not counted) goes there
//   snippets   { "<path>": <n> }: the n-th code block of the whole lesson (text blocks not counted), for a snippet
//              outside the worked example that the setup steps should still compile
//   write      { "<path>": "<content>" }: files the lesson describes in words, e.g. a module registration
//   borrow     { "<path>": "<topic>/<lesson>#<n>" }: a code block from an earlier lesson the example builds on
//   setup      shell commands that must succeed, in order (build, test)
//   serve      { "cmd", "url", "secs" }: start a server and wait until the URL answers
//   run        a shell command, or "block:<n>" to run the n-th code block (e.g. the lesson's curl commands);
//              its stdout is compared with the lesson's text block number `expect` (default: the last one)
//   expect     false to check only that every step succeeds
// Commands run in bash (CI: Linux). BASH overrides the shell; the scaffold uses mvn, npm and npx from PATH.
import { readFileSync, writeFileSync, mkdirSync, rmSync, cpSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { spawn, spawnSync } from "node:child_process";

const isWin = process.platform === "win32";
const bash = process.env.BASH ?? "bash";
const templates = join(import.meta.dirname, "example-projects");

/** Every fenced block in some Markdown, in order: [{ lang, code }]. */
function fencedBlocks(text) {
  return [...text.matchAll(/```(\w*)\n([\s\S]*?)```/g)].map((m) => ({ lang: m[1] || "plain", code: m[2] }));
}

/** Every fenced block of the worked example, in order: [{ lang, code }]. */
export function workedBlocks(md) {
  md = md.replace(/\r\n/g, "\n");
  const start = md.indexOf("\n## Worked example");
  if (start < 0) return [];
  const end = md.indexOf("\n## ", start + 5);
  return fencedBlocks(md.slice(start, end < 0 ? undefined : end));
}

function sh(cmd, cwd, timeout = 900_000) {
  const r = spawnSync(bash, ["-c", cmd], { cwd, encoding: "utf8", timeout, maxBuffer: 64 * 1024 * 1024, env: { ...process.env, NO_COLOR: "1" } });
  return { code: r.status, stdout: r.stdout ?? "", stderr: (r.stderr ?? "") + (r.error ? String(r.error) : "") };
}

function killTree(child) {
  try {
    if (isWin) spawnSync("taskkill", ["/pid", String(child.pid), "/T", "/F"]);
    else process.kill(-child.pid, "SIGTERM");
  } catch { /* already gone */ }
}

async function serve({ cmd, url, secs = 180 }, cwd) {
  // exec: the server replaces the shell, and on Linux gets its own process group so the whole tree can be stopped.
  const child = spawn(bash, ["-c", `exec ${cmd}`], { cwd, detached: !isWin, stdio: ["ignore", "pipe", "pipe"] });
  let log = "";
  child.stdout.on("data", (d) => { log += d; });
  child.stderr.on("data", (d) => { log += d; });
  const deadline = Date.now() + secs * 1000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) throw new Error(`server exited (${child.exitCode}):\n${log.slice(-1500)}`);
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(2000) });
      await res.body?.cancel();
      return { stop: () => killTree(child), log: () => log };
    } catch { await new Promise((r) => setTimeout(r, 500)); }
  }
  killTree(child);
  throw new Error(`server not ready at ${url} after ${secs}s:\n${log.slice(-1500)}`);
}

function springScaffold(dir, p) {
  const name = p.name;
  const pkg = `com.example.${name}`;
  const Name = name[0].toUpperCase() + name.slice(1);
  const dep = (g, a, v, scope) => `    <dependency><groupId>${g}</groupId><artifactId>${a}</artifactId>${v ? `<version>${v}</version>` : ""}${scope ? `<scope>${scope}</scope>` : ""}</dependency>`;
  const deps = [
    ...(p.starters ?? []).map((s) => dep("org.springframework.boot", `spring-boot-starter-${s}`)),
    ...(p.deps ?? []).map((c) => { const [g, a, v] = c.split(":"); return dep(g, a, v); }),
    ...(p.testStarters ?? p.starters ?? []).map((s) => dep("org.springframework.boot", `spring-boot-starter-${s}-test`, null, "test")),
  ];
  const pom = readFileSync(join(templates, "spring-boot/pom.xml"), "utf8")
    .replaceAll("{{name}}", name)
    .replace("{{dependencies}}", deps.join("\n"));
  writeFileSync(join(dir, "pom.xml"), pom);
  // app: false when the lesson brings its own @SpringBootApplication class.
  if (p.app === false) return writeProps(dir, name);
  const app = join(dir, `src/main/java/com/example/${name}/${Name}Application.java`);
  mkdirSync(dirname(app), { recursive: true });
  // appAnnotations: annotations a lesson asks you to add to the generated class, as fully qualified names.
  const extra = p.appAnnotations ?? [];
  const imports = extra.map((a) => `import ${a};\n`).join("");
  const annotations = extra.map((a) => `@${a.split(".").pop()}\n`).join("");
  writeFileSync(app, `package ${pkg};\n\nimport org.springframework.boot.SpringApplication;\nimport org.springframework.boot.autoconfigure.SpringBootApplication;\n${imports}\n@SpringBootApplication\n${annotations}public class ${Name}Application {\n    public static void main(String[] args) {\n        SpringApplication.run(${Name}Application.class, args);\n    }\n}\n`);
  writeProps(dir, name);
}

function writeProps(dir, name) {
  const props = join(dir, "src/main/resources/application.properties");
  mkdirSync(dirname(props), { recursive: true });
  writeFileSync(props, `spring.application.name=${name}\n`);
}

/** Runs one project-mode example. Returns { ok, why } and, when compared, { expected, actual } for compare(). */
export async function runProject(key, md, p, work) {
  const blocks = workedBlocks(md);
  const code = blocks.filter((b) => b.lang !== "text");
  const texts = blocks.filter((b) => b.lang === "text");
  const dir = join(work, key.replace("/", "__"));
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });

  if (p.template === "spring-boot") springScaffold(dir, p);
  else if (p.template) cpSync(join(templates, p.template), dir, { recursive: true });
  if (p.template === "nest" && p.npm?.length) {
    const pkg = JSON.parse(readFileSync(join(dir, "package.json"), "utf8"));
    for (const spec of p.npm) {
      const at = spec.lastIndexOf("@");
      pkg.dependencies[spec.slice(0, at)] = spec.slice(at + 1);
    }
    writeFileSync(join(dir, "package.json"), JSON.stringify(pkg, null, 2));
  }
  for (const [n, path] of Object.entries(p.files ?? {})) {
    const block = code[Number(n) - 1];
    if (!block) return { ok: false, why: `examples.json: there is no code block ${n} in the worked example` };
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), block.code);
  }
  const lessonCode = fencedBlocks(md.replace(/\r\n/g, "\n")).filter((b) => b.lang !== "text");
  for (const [path, n] of Object.entries(p.snippets ?? {})) {
    const block = lessonCode[Number(n) - 1];
    if (!block) return { ok: false, why: `examples.json: there is no code block ${n} in the lesson` };
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), block.code);
  }
  // borrow: { "<path>": "<topic>/<lesson>#<n>" } for a file a lesson builds on from an earlier lesson.
  for (const [path, ref] of Object.entries(p.borrow ?? {})) {
    const [other, n] = ref.split("#");
    const source = readFileSync(join(import.meta.dirname, "../content/lessons", `${other}.md`), "utf8");
    const block = workedBlocks(source).filter((b) => b.lang !== "text")[Number(n) - 1];
    if (!block) return { ok: false, why: `examples.json: ${ref} has no such code block` };
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), block.code);
  }
  for (const [path, content] of Object.entries(p.write ?? {})) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), content);
  }

  for (const cmd of p.setup ?? []) {
    const r = sh(cmd, dir);
    if (r.code !== 0) return { ok: false, why: `\`${cmd}\` failed (exit ${r.code}):\n${(r.stdout + r.stderr).slice(-2500)}` };
  }
  let server;
  try {
    if (p.serve) server = await serve(p.serve, dir);
    if (!p.run) return { ok: true };
    const cmd = p.run.startsWith("block:") ? code[Number(p.run.slice(6)) - 1]?.code : p.run;
    if (!cmd) return { ok: false, why: `examples.json: no code block for ${p.run}` };
    const r = sh(cmd, dir, 600_000); // a first Maven or npm download can be slow
    if (r.code !== 0) return { ok: false, why: `\`${p.run}\` failed (exit ${r.code}):\n${(r.stdout + r.stderr).slice(-2000)}${server ? `\nserver log:\n${server.log().slice(-1500)}` : ""}` };
    if (p.expect === false) return { ok: true };
    const expected = texts[(p.expect ?? texts.length) - 1]?.code;
    // With no text block, the manifest must say what to look for ("contains"); check-examples.mjs decides.
    return { ok: null, expected, actual: r.stdout };
  } catch (e) {
    return { ok: false, why: String(e.message ?? e) };
  } finally {
    server?.stop();
  }
}
