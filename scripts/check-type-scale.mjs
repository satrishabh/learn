#!/usr/bin/env node
// Fails when a font size in src/ is set outside the type scale in design-tokens.json: the fixed steps
// (13/15/17/22/28/40) and the fluid heading roles (hero, page-title, section-title).
// Use the token utilities (text-caption … text-display, text-hero, text-page-title, text-section-title) in class
// strings and @apply, and var(--text-*) in CSS. Relative sizes (em, %) are allowed; a new fluid size belongs in
// design-tokens.json as its own role, not as a clamp() in a component.
// Escape hatch for a deliberate exception: put `allow-raw-type` in a comment on the same line.
import { readdirSync, readFileSync } from "node:fs";
import { dirname, extname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const SRC = join(root, "src");
const ALLOWED_FILES = new Set(["src/styles/tokens.css"]);
const CLASS_FILES = new Set([".ts", ".tsx", ".js", ".jsx", ".html"]);
const CSS_FILES = new Set([".css"]);
// Tailwind's own size steps, and hand-typed sizes such as text-[11px] or text-[clamp(2rem,5vw,3rem)].
const RAW_CLASS = /(?<![\w-])text-(?:xs|sm|base|lg|xl|[2-9]xl|\[(?:[\d.]+(?:px|rem)|clamp\([^\]]*\))\])(?![\w-])/g;
const RAW_FONT_SIZE = /font-size:\s*(?:[\d.]+(?:px|rem)|clamp\([^;]*\))\s*(?:!important\s*)?(?:;|$)/g;
// Line height and letter spacing have roles too: leading-display/heading/body/reading and
// tracking-display/heading/label (var(--leading-*) and var(--tracking-*) in CSS).
const RAW_LEADING_CLASS = /(?<![\w-])leading-(?:none|tight|snug|normal|relaxed|loose|\d+|\[[^\]]+\])(?![\w-])/g;
const RAW_TRACKING_CLASS = /(?<![\w-])tracking-(?:tighter|tightest|tight|normal|wide|wider|widest|\[[^\]]+\])(?![\w-])/g;
const RAW_LINE_HEIGHT = /line-height:\s*[\d.]+(?:px|rem|em|%)?\s*(?:!important\s*)?(?:;|$)/g;
const RAW_LETTER_SPACING = /letter-spacing:\s*-?(?:0?\.\d+|[1-9][\d.]*)(?:em|px|rem)\s*(?:!important\s*)?(?:;|$)/g;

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
      if (!css || applying) for (const re of [RAW_CLASS, RAW_LEADING_CLASS, RAW_TRACKING_CLASS]) for (const match of line.matchAll(re)) report(match);
      if (css) for (const re of [RAW_FONT_SIZE, RAW_LINE_HEIGHT, RAW_LETTER_SPACING]) for (const match of line.matchAll(re)) report(match);
    });
}

if (problems.length) {
  console.error(`lint:type: ${problems.length} font size, line height or letter spacing value(s) outside the type roles:`);
  for (const problem of problems) console.error(`  ${problem}`);
  console.error(
    "Sizes: text-caption (13), text-callout (15), text-body (17), text-title (22), text-headline (28), text-display (40), or the fluid text-hero, text-page-title and text-section-title. " +
      "Line height: leading-display, leading-heading, leading-body, leading-reading. Letter spacing: tracking-display, tracking-heading, tracking-label. In CSS use var(--text-*), var(--leading-*), var(--tracking-*).",
  );
  process.exit(1);
}
console.log("lint:type: every font size, line height and letter spacing in src/ uses a type role");
