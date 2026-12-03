#!/usr/bin/env node
// Runs the SQL worked examples and compares their results with the lessons.
//
//   node scripts/check-sql.mjs [--only <topic>/<lesson>,...] [--print]
//
// A lesson takes part when its "## Worked example" section contains ```sql blocks and a ```text block, in one of
// two output formats. The sql blocks run, in order, in a fresh PGlite database (PostgreSQL compiled to WebAssembly,
// the version pinned in package.json), and the output must equal the first text block after the first sql block,
// except for the planner's estimates in EXPLAIN plans, "(cost=... rows=... width=...)", which depend on ANALYZE's
// sample.
//
// - Lessons whose Baseline says they run "through PGlite" (SQL Interviews) print each result the compact way those
//   lessons show it: headers and text left-aligned, numbers right-aligned, NULL written out, a blank line between
//   tables; EXPLAIN plans one line per plan row. The whole script runs as one batch.
// - Lessons whose expected output has a psql row-count footer, "(3 rows)", print what psql prints: centred headers,
//   numbers right-aligned, NULL empty, the footer and a blank line. Statements run one at a time, and a failing
//   statement prints psql's "ERROR:  ..." and "DETAIL:  ..." lines and the script carries on, as psql does.
//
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

/** One result in psql's default aligned format, with its "(N rows)" footer and the blank line after it. */
export function formatPsql({ fields, rows }) {
  const cells = rows.map((r) => fields.map((f) => (r[f.name] === null ? "" : String(r[f.name]))));
  const widths = fields.map((f, i) => Math.max(f.name.length, ...cells.map((c) => c[i].length)));
  const right = fields.map((f) => NUMERIC.has(f.dataTypeID));
  const center = (s, w) => { const pad = w - s.length, left = Math.floor(pad / 2); return " ".repeat(left) + s + " ".repeat(pad - left); };
  return [
    " " + fields.map((f, i) => center(f.name, widths[i])).join(" | "),
    widths.map((w) => "-".repeat(w + 2)).join("+"),
    ...cells.map((c) => " " + c.map((v, i) => (right[i] ? v.padStart(widths[i]) : v.padEnd(widths[i]))).join(" | ")),
    `(${rows.length} ${rows.length === 1 ? "row" : "rows"})`,
    "",
  ].map((l) => l.trimEnd()).join("\n");
}

/** Splits a script into statements, keeping quoted strings, dollar-quoted bodies and comments intact. */
export function splitStatements(sql) {
  const out = [];
  let cur = "", i = 0;
  const skipTo = (end) => { cur += sql.slice(i, end); i = end; };
  while (i < sql.length) {
    const c = sql[i], two = sql.slice(i, i + 2);
    if (two === "--") { const e = sql.indexOf("\n", i); skipTo(e < 0 ? sql.length : e); continue; }
    if (two === "/*") { const e = sql.indexOf("*/", i + 2); skipTo(e < 0 ? sql.length : e + 2); continue; }
    if (c === "'" || c === '"') {
      let j = i + 1;
      while (j < sql.length && !(sql[j] === c && sql[j + 1] !== c)) j += sql[j] === c ? 2 : 1;
      skipTo(Math.min(j + 1, sql.length));
      continue;
    }
    const tag = c === "$" ? sql.slice(i).match(/^\$[A-Za-z_]*\$/)?.[0] : undefined;
    if (tag) { const e = sql.indexOf(tag, i + tag.length); skipTo(e < 0 ? sql.length : e + tag.length); continue; }
    if (c === ";") { out.push(cur); cur = ""; i++; continue; }
    cur += c;
    i++;
  }
  out.push(cur);
  const code = (s) => s.replace(/--[^\n]*/g, "").replace(/\/\*[\s\S]*?\*\//g, "").trim();
  return out.filter((s) => code(s)).map((s) => s.trim());
}

// Every value as the text PostgreSQL sends, never converted to a JavaScript number, Date or BigInt.
const RAW = Object.fromEntries(Array.from({ length: 10_000 }, (_, oid) => [oid, (text) => text]));

export async function runSql(sql) {
  const db = await PGlite.create();
  try {
    const results = await db.exec(sql, { parsers: RAW });
    return results.filter((r) => r.fields.length > 0).map(formatResult).join("\n\n");
  } finally {
    await db.close();
  }
}

/** Runs a script statement by statement and prints what psql would, carrying on after an error. */
export async function runPsql(sql) {
  const db = await PGlite.create();
  const out = [];
  try {
    for (const statement of splitStatements(sql)) {
      try {
        const result = await db.query(statement, [], { parsers: RAW });
        if (result.fields.length) out.push(formatPsql(result));
      } catch (e) {
        out.push(`ERROR:  ${e.message}`);
        if (e.detail) out.push(`DETAIL:  ${e.detail}`);
        if (e.hint) out.push(`HINT:  ${e.hint}`);
      }
    }
  } finally {
    await db.close();
  }
  return out.join("\n");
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
    if (!ex) continue;
    const lessonFormat = /^\*\*Baseline:\*\*[^\n]*run through PGlite/m.test(md);
    const psqlFormat = !lessonFormat && /^\(\d+ rows?\)$/m.test(ex.expected);
    if (!lessonFormat && !psqlFormat) continue;
    let actual;
    try {
      actual = await (psqlFormat ? runPsql(ex.sql) : runSql(ex.sql));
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
