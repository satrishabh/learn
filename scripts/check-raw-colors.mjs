#!/usr/bin/env node
// Fails when a raw hex colour, or a fixed Tailwind palette class such as text-white, appears in src/
// outside src/styles/tokens.css.
// Colours belong in design-tokens.json; use var(--color-*) in CSS or a token utility (bg-surface) in TSX.
// Escape hatch for a deliberate exception: put `allow-raw-color` in a comment on the same line.
import { readdirSync, readFileSync } from "node:fs";
import { dirname, extname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const SRC = join(root, "src");
const ALLOWED_FILES = new Set(["src/styles/tokens.css"]);
const EXTENSIONS = new Set([".css", ".ts", ".tsx", ".js", ".jsx", ".mjs", ".html", ".svg"]);
// #rgb, #rgba, #rrggbb, #rrggbbaa not preceded by a word character or & (skips &#123; entities and ids like a#b).
const RAW_HEX = /(?<![\w&])#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})(?![\w-])/g;
// Tailwind's fixed palette (text-white, bg-black/50, hover:bg-gray-100) names a value, not a role, so it does not
// follow data-theme: white text on the accent fails in dark mode. Use a token utility (text-on-accent, bg-surface).
const CLASS_FILES = new Set([".ts", ".tsx", ".js", ".jsx", ".html"]);
const PALETTE =
  "white|black|(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\\d{2,3}";
const RAW_CLASS = new RegExp(
  `(?<![\\w-])(?:bg|text|border(?:-[trblxy])?|ring|ring-offset|fill|stroke|from|via|to|shadow|outline|divide|placeholder|decoration|caret|accent)-(?:${PALETTE})(?:\\/\\d+)?(?![\\w-])`,
  "g",
);

function* walk(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) yield* walk(path);
    else if (EXTENSIONS.has(extname(entry.name))) yield path;
  }
}

const problems = [];
for (const file of walk(SRC)) {
  const rel = relative(root, file).replace(/\\/g, "/");
  if (ALLOWED_FILES.has(rel)) continue;
  let inApply = false; // an @apply list can run over several lines until its ";"
  readFileSync(file, "utf8")
    .split(/\r?\n/)
    .forEach((line, index) => {
      const applying = inApply || /@apply\s/.test(line);
      inApply = applying && !line.includes(";");
      if (line.includes("allow-raw-color")) return;
      for (const match of line.matchAll(RAW_HEX)) problems.push(`${rel}:${index + 1}:${match.index + 1}  ${match[0]}`);
      // Class strings in code, and @apply lists in CSS (where .btn once hid text-white).
      if (!CLASS_FILES.has(extname(file)) && !applying) return;
      for (const match of line.matchAll(RAW_CLASS)) problems.push(`${rel}:${index + 1}:${match.index + 1}  ${match[0]}`);
    });
}

if (problems.length) {
  console.error(`lint:colors: ${problems.length} raw colour(s) outside src/styles/tokens.css:`);
  for (const problem of problems) console.error(`  ${problem}`);
  console.error(
    "Use a token utility for the colour's role (text-on-accent, bg-surface). If no token fits, add one to design-tokens.json and run `npm run tokens`.",
  );
  process.exit(1);
}
console.log("lint:colors: no raw hex colours or fixed palette classes in src/ outside src/styles/tokens.css");
