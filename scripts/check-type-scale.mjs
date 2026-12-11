#!/usr/bin/env node
// Fails when a font size in src/ is set outside the type scale in design-tokens.json (13/15/17/22/28/40).
// Use the token utilities (text-caption, text-callout, text-body, text-title, text-headline, text-display) in
// class strings and @apply, and var(--text-*) in CSS. Fluid sizes (clamp()) and relative sizes (em, %) are allowed.
// Escape hatch for a deliberate exception: put `allow-raw-type` in a comment on the same line.
import { readdirSync, readFileSync } from "node:fs";
import { dirname, extname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const SRC = join(root, "src");
const ALLOWED_FILES = new Set(["src/styles/tokens.css"]);
const CLASS_FILES = new Set([".ts", ".tsx", ".js", ".jsx", ".html"]);
const CSS_FILES = new Set([".css"]);
// Tailwind's own size steps, and hand-typed px or rem sizes such as text-[11px].
const RAW_CLASS = /(?<![\w-])text-(?:xs|sm|base|lg|xl|[2-9]xl|\[[\d.]+(?:px|rem)\])(?![\w-])/g;
const RAW_FONT_SIZE = /font-size:\s*[\d.]+(?:px|rem)\s*(?:!important\s*)?(?:;|$)/g;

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
      if (line.includes("allow-raw-type")) return;
      const report = (match) => problems.push(`${rel}:${index + 1}:${match.index + 1}  ${match[0].trim()}`);
      if (!css || applying) for (const match of line.matchAll(RAW_CLASS)) report(match);
      if (css) for (const match of line.matchAll(RAW_FONT_SIZE)) report(match);
    });
}

if (problems.length) {
  console.error(`lint:type: ${problems.length} font size(s) outside the type scale:`);
  for (const problem of problems) console.error(`  ${problem}`);
  console.error(
    "Use text-caption (13), text-callout (15), text-body (17), text-title (22), text-headline (28) or text-display (40), or var(--text-*) in CSS.",
  );
  process.exit(1);
}
console.log("lint:type: every font size in src/ uses the type scale");
