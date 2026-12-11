#!/usr/bin/env node
// Fails when a corner radius in src/ is set outside the radius roles in design-tokens.json:
// control (buttons, fields, chips), card (cards and panels) and sheet (sheets and dialogs), plus full and none.
// Use rounded-control / rounded-card / rounded-sheet in class strings and @apply, and var(--radius-*) in CSS.
// calc() built from a token is fine, e.g. a container around control-radius buttons: calc(var(--radius-control) + 4px).
// Escape hatch for a deliberate exception: put `allow-raw-radius` in a comment on the same line.
import { readdirSync, readFileSync } from "node:fs";
import { dirname, extname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const SRC = join(root, "src");
const ALLOWED_FILES = new Set(["src/styles/tokens.css"]);
const CLASS_FILES = new Set([".ts", ".tsx", ".js", ".jsx", ".html"]);
const CSS_FILES = new Set([".css"]);
// rounded, rounded-lg, rounded-t-xl, rounded-[10px] … but not rounded-full, rounded-none or the token roles.
const SIDE = "(?:-(?:t|b|l|r|s|e|tl|tr|bl|br|ss|se|es|ee))?";
const RAW_CLASS = new RegExp(`(?<![\\w-])rounded${SIDE}(?:-(?:sm|md|lg|xl|2xl|3xl|\\[[^\\]]+\\]))?(?![\\w-])`, "g");
// A border-radius with a length in it, unless the length is 0, a pill (999px) or a circle (50%), or a token is used.
const RADIUS_DECL = /border(?:-[a-z]+)?-radius:\s*([^;]+);?/g;
const RAW_LENGTH = /(?<![\w.-])(?!0(?![\d.])|999px|50%)[\d.]+(?:px|rem|em|%)/;

function* walk(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) yield* walk(path);
    else if (CLASS_FILES.has(extname(entry.name)) || CSS_FILES.has(extname(entry.name))) yield path;
  }
}

const problems = [];
for (const file of walk(SRC)) {
  const rel = relative(root, file).replace(/\\/g, "/");
  if (ALLOWED_FILES.has(rel)) continue;
  const css = CSS_FILES.has(extname(file));
  let inApply = false; // an @apply list can run over several lines until its ";"
  readFileSync(file, "utf8")
    .split(/\r?\n/)
    .forEach((line, index) => {
      const applying = inApply || /@apply\s/.test(line);
      inApply = applying && !line.includes(";");
      if (line.includes("allow-raw-radius")) return;
      const at = (match) => `${rel}:${index + 1}:${match.index + 1}  ${match[0].trim()}`;
      if (!css || applying) for (const match of line.matchAll(RAW_CLASS)) problems.push(at(match));
      if (!css) return;
      for (const match of line.matchAll(RADIUS_DECL)) {
        const value = match[1].replace(/var\([^)]*\)/g, "");
        // In calc(), a px offset next to a token is fine; outside calc() any raw length is a problem.
        const outside = value.replace(/calc\([^)]*\)/g, "");
        if (RAW_LENGTH.test(outside) || (/calc\(/.test(value) && !/var\(--radius-/.test(match[1]))) problems.push(at(match));
      }
    });
}

if (problems.length) {
  console.error(`lint:radius: ${problems.length} corner radius value(s) outside the radius roles:`);
  for (const problem of problems) console.error(`  ${problem}`);
  console.error(
    "Use rounded-control (buttons, fields, chips), rounded-card (cards, panels) or rounded-sheet (sheets, dialogs), or var(--radius-*) in CSS.",
  );
  process.exit(1);
}
console.log("lint:radius: every corner radius in src/ uses a radius role");
