#!/usr/bin/env node
// Runs the SQL worked examples and compares their results with the lessons.
//
//   node scripts/check-sql.mjs [--only <topic>/<lesson>,...] [--print]
//
// A lesson takes part when its Baseline says it runs "through PGlite" and its "## Worked example" section
// contains ```sql blocks and a ```text block. Every sql
// block in the section runs, in order, in a fresh PGlite database (PostgreSQL compiled to WebAssembly, the version
// pinned in package.json). Each statement that returns rows is printed the way the lessons show results: headers
// and text left-aligned, numbers right-aligned, NULL written out, tables separated by a blank line; EXPLAIN plans
// print one line per plan row. The output must equal the first text block after the first sql block, except for
// the planner's estimates in EXPLAIN plans, "(cost=... rows=... width=...)", which depend on ANALYZE's sample.
// --print shows the actual output, to write or update a lesson.
import { readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { PGlite } from "@electric-sql/pglite";

const root = resolve(import.meta.dirname, "..");
const args = process.argv.slice(2);
const only = args.includes("--only") ? args[args.indexOf("--only") + 1].split(",") : null;

// Types psql right-aligns: integers, floating point, numeric, money, oid.
const NUMERIC = new Set([20, 21, 23, 26, 700, 701, 790, 1700]);

/** The SQL blocks of a lesson's worked example and the result text after the first of them. */
export function extractSql(md) {
  const start = md.search(/^## Worked example\s*$/m);
  if (start < 0) return null;
  const rest = md.slice(start + 1);
  const next = rest.search(/^## /m);
  const section = next < 0 ? rest : rest.slice(0, next);
  const blocks = [...section.matchAll(/```sql\n([\s\S]*?)```/g)];
  if (!blocks.length) return null;
  const expected = section.slice(blocks[0].index).match(/```text\n([\s\S]*?)```/)?.[1];
  if (expected === undefined) return null;
  return { sql: blocks.map((b) => b[1]).join("\n"), expected };
}

/** One result set in the lessons' table format. */
export function formatResult(result) {
  const { fields, rows } = result;
  if (fields.length === 1 && fields[0].name === "QUERY PLAN") return rows.map((r) => r["QUERY PLAN"]).join("\n");
  const cells = rows.map((r) => fields.map((f) => (r[f.name] === null ? "NULL" : String(r[f.name]))));
  const widths = fields.map((f, i) => Math.max(f.name.length, ...cells.map((c) => c[i].length)));
  const right = fields.map((f) => NUMERIC.has(f.dataTypeID));
  const line = (values, align) => " " + values.map((v, i) => (align[i] && v !== "NULL" ? v.padStart(widths[i]) : v.padEnd(widths[i]))).join(" | ");
  return [
    line(fields.map((f) => f.name), fields.map(() => false)).trimEnd(),
    widths.map((w) => "-".repeat(w + 2)).join("+"),
    ...cells.map((c) => line(c, right).trimEnd()),
  ].join("\n");
}

export async function runSql(sql) {
  const db = await PGlite.create();
  try {
    // Every value as the text PostgreSQL sends, never converted to a JavaScript number, Date or BigInt.
    const raw = Object.fromEntries(Array.from({ length: 10_000 }, (_, oid) => [oid, (text) => text]));
    const results = await db.exec(sql, { parsers: raw });
    return results.filter((r) => r.fields.length > 0).map(formatResult).join("\n\n");
  } finally {
    await db.close();
  }
}

async function main() {
  const lessonsDir = join(root, "content/lessons");
  const lessons = readdirSync(lessonsDir).flatMap((topic) =>
    readdirSync(join(lessonsDir, topic)).filter((f) => f.endsWith(".md")).map((f) => `${topic}/${f.slice(0, -3)}`));
  let pass = 0, fail = 0;
  for (const key of lessons) {
    if (only && !only.includes(key)) continue;
    const md = readFileSync(join(lessonsDir, `${key}.md`), "utf8");
    const ex = extractSql(md);
    if (!ex || !/^\*\*Baseline:\*\*[^\n]*run through PGlite/m.test(md)) continue;
    let actual;
    try {
      actual = await runSql(ex.sql);
    } catch (e) {
      fail++;
      console.log(`FAIL ${key}\n  ${String(e.message ?? e)}`);
      continue;
    }
    if (args.includes("--print")) console.log(`--- ${key}\n${actual}`);
    const estimate = /\(cost=[\d.]+\.\.[\d.]+ rows=\d+ width=\d+\)/g;
    const norm = (text) => text.replace(/\r\n/g, "\n").replace(/\s+$/, "").split("\n")
      .map((l) => l.trimEnd().replace(estimate, "(cost=...)"));
    const exp = norm(ex.expected);
    const act = norm(actual);
    const at = exp.findIndex((l, i) => l !== act[i]);
    if (at < 0 && exp.length === act.length) {
      pass++;
      console.log(`PASS ${key}`);
    } else {
      fail++;
      const i = at < 0 ? Math.min(exp.length, act.length) : at;
      console.log(`FAIL ${key}: differs at line ${i + 1}\n  expected: ${exp[i] ?? "(end)"}\n  actual:   ${act[i] ?? "(end)"}`);
    }
  }
  console.log(`\n${pass} passed, ${fail} failed`);
  if (fail) process.exitCode = 1;
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(import.meta.filename)) await main();
