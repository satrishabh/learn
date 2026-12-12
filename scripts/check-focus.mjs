#!/usr/bin/env node
// Fails when code in src/ removes the focus outline: outline-none / outline-0 classes (with any variant, such as
// focus:outline-none) or outline: none / 0 in CSS. Every control gets the global :focus-visible ring (2px accent);
// a component that hides it leaves keyboard users unable to see where they are (WCAG 2.4.7).
// Escape hatch for an element that is never a Tab stop (for example a skip-link target focused from code):
// put `allow-no-outline` and the reason in a comment on the same line.
import { readdirSync, readFileSync } from "node:fs";
import { dirname, extname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const SRC = join(root, "src");
const ALLOWED_FILES = new Set(["src/styles/tokens.css"]);
const CLASS_FILES = new Set([".ts", ".tsx", ".js", ".jsx", ".html"]);
const CSS_FILES = new Set([".css"]);
const RAW_CLASS = /(?<![\w-])(?:[\w-]+:)*outline-(?:none|0)(?![\w-])/g;
const RAW_CSS = /(?<![\w-])outline(?:-style|-width)?\s*:\s*(?:none|0(?:px)?)\s*(?:!important\s*)?(?:;|$)/g;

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
      if (line.includes("allow-no-outline")) return;
      const at = (m) => problems.push(`${rel}:${index + 1}:${m.index + 1}  ${m[0].trim()}`);
      if (!css || applying) for (const m of line.matchAll(RAW_CLASS)) at(m);
      if (css && !applying) for (const m of line.matchAll(RAW_CSS)) at(m);
    });
}

if (problems.length) {
  console.error(`lint:focus: ${problems.length} place(s) remove the focus outline:`);
  for (const problem of problems) console.error(`  ${problem}`);
  console.error("Keep the global :focus-visible ring. To recolour it on a dark surface, set outline-color instead of removing it.");
  process.exit(1);
}
console.log("lint:focus: no focus outline is removed in src/");
