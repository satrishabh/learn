#!/usr/bin/env node
// Fails when a duration or easing in src/ is set outside the motion tokens in design-tokens.json:
// instant (press), fast (hover, colour), base (small moves), slow (larger moves), emphasis (one-off moments),
// and the standard, spring and exit curves. Token durations drop to 0.01ms under prefers-reduced-motion, so
// motion built from them respects that setting by default.
// Checked: transition and animation declarations in CSS, duration-* and ease-* classes, and inline style strings
// such as "transform 240ms ease-out". Delays are choreography and are not checked.
// Escape hatch for a deliberate exception: put `allow-raw-motion` and the reason in a comment on the same line.
import { readdirSync, readFileSync } from "node:fs";
import { dirname, extname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const SRC = join(root, "src");
const ALLOWED_FILES = new Set(["src/styles/tokens.css"]);
const CLASS_FILES = new Set([".ts", ".tsx", ".js", ".jsx", ".html"]);
const CSS_FILES = new Set([".css"]);
const RAW_CLASS = /(?<![\w-])(?:[\w-]+:)*(?:duration-(?:\d+|\[[^\]]+\])|ease-(?:in|out|in-out|linear|\[[^\]]+\]))(?![\w-])/g;
const DECL = /(?<![\w-])(transition|transition-duration|transition-timing-function|animation|animation-duration|animation-timing-function)\s*:\s*([^;{}]*)/g;
// A time above 1ms (0.01ms is how reduced motion switches things off), a cubic-bezier() or steps(), or a keyword curve.
const RAW_TIME = /(?<![\w.-])(\d*\.?\d+)(ms|s)\b/g;
const RAW_CURVE = /cubic-bezier\(|steps\(|(?<![\w-])(?:ease|ease-in|ease-out|ease-in-out|linear)(?![\w-])/g;
const INLINE = /["'`][^"'`]*\b\d*\.?\d+m?s\s+(?:ease|ease-in|ease-out|ease-in-out|linear|cubic-bezier)[^"'`]*["'`]/g;

const rawValue = (value) => {
  for (const t of value.matchAll(RAW_TIME)) if ((t[2] === "s" ? +t[1] * 1000 : +t[1]) > 1) return t[0];
  const c = value.match(RAW_CURVE);
  return c ? c[0] : null;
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
  let inDecl = null; // a transition list can run over several lines until its ";"
  readFileSync(file, "utf8")
    .split(/\r?\n/)
    .forEach((line, index) => {
      const applying = inApply || /@apply\s/.test(line);
      inApply = applying && !line.includes(";");
      const at = (col, text) => problems.push(`${rel}:${index + 1}:${col + 1}  ${text}`);
      if (line.includes("allow-raw-motion")) { inDecl = null; return; }
      if (!css || applying) for (const m of line.matchAll(RAW_CLASS)) at(m.index, m[0]);
      if (!css) for (const m of line.matchAll(INLINE)) at(m.index, m[0]);
      if (css && !applying) {
        if (inDecl) {
          const bad = rawValue(line.split(";")[0]);
          if (bad) at(0, `${inDecl}: … ${line.trim()}  (${bad})`);
          if (line.includes(";")) inDecl = null;
        }
        for (const m of line.matchAll(DECL)) {
          const bad = rawValue(m[2]);
          if (bad) at(m.index, `${m[0].trim()}  (${bad})`);
          if (!line.slice(m.index).includes(";")) inDecl = m[1];
        }
      }
    });
}

if (problems.length) {
  console.error(`lint:motion: ${problems.length} duration or easing value(s) outside the motion tokens:`);
  for (const problem of problems) console.error(`  ${problem}`);
  console.error(
    "Use var(--duration-instant|fast|base|slow|emphasis) and var(--ease-standard|spring|exit) in CSS and inline styles, or duration-fast / ease-standard classes.",
  );
  process.exit(1);
}
console.log("lint:motion: every duration and easing in src/ uses a motion token");
