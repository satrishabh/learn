#!/usr/bin/env node
// Fails when padding, margin or gap in src/ falls off the 4px spacing grid in design-tokens.json.
// Tailwind's whole steps (p-3, gap-6) are already on the grid; its half steps (gap-1.5 = 6px, p-2.5 = 10px) are not,
// except the 0.5 step (2px), which is kept for hairline and optical nudges. 0, 1 and 2px are allowed for the same reason.
// Escape hatch for a deliberate exception: put `allow-off-grid` in a comment on the same line.
import { readdirSync, readFileSync } from "node:fs";
import { dirname, extname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const SRC = join(root, "src");
const ALLOWED_FILES = new Set(["src/styles/tokens.css"]);
const CLASS_FILES = new Set([".ts", ".tsx", ".js", ".jsx", ".html"]);
const CSS_FILES = new Set([".css"]);
const UTIL = "(?:m|mt|mb|ml|mr|mx|my|ms|me|p|pt|pb|pl|pr|px|py|ps|pe|gap|gap-x|gap-y|space-x|space-y)";
// A half step other than 0.5, or an arbitrary value such as p-[10px].
const CLASS = new RegExp(`(?<![\\w-])-?${UTIL}-(?:(\\d+\\.5)|\\[([^\\]]+)\\])(?![\\w-])`, "g");
const CSS_PROP = /(?<![\w-])(?:padding|margin|gap|row-gap|column-gap)(?:-[a-z-]+)?\s*:([^;}]*)/g;
const LENGTH = /(?<![\w.-])(\d+(?:\.\d+)?)(px|rem)\b/g;
const offGrid = (n, unit) => {
  const px = unit === "rem" ? n * 16 : n;
  return px > 2 && px % 4 !== 0;
};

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
      if (line.includes("allow-off-grid")) return;
      const at = (col, text) => problems.push(`${rel}:${index + 1}:${col + 1}  ${text}`);
      if (!css || applying) {
        for (const m of line.matchAll(CLASS)) {
          const [whole, half, arbitrary] = m;
          if (half && half !== "0.5") at(m.index, whole);
          if (arbitrary) {
            const v = arbitrary.match(/^(\d+(?:\.\d+)?)(px|rem)$/);
            if (!v || offGrid(+v[1], v[2])) at(m.index, whole);
          }
        }
      }
      if (css && !applying) {
        for (const m of line.matchAll(CSS_PROP)) {
          for (const l of m[1].matchAll(LENGTH)) if (offGrid(+l[1], l[2])) at(m.index, `${m[0].trim()}  (${l[0]})`);
        }
      }
    });
}

if (problems.length) {
  console.error(`lint:spacing: ${problems.length} spacing value(s) off the 4px grid:`);
  for (const problem of problems) console.error(`  ${problem}`);
  console.error("Use whole Tailwind steps (gap-2 = 8px, p-3 = 12px) and multiples of 4px in CSS. 0.5 (2px) is kept for hairlines.");
  process.exit(1);
}
console.log("lint:spacing: every padding, margin and gap in src/ is on the 4px grid");
