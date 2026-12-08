#!/usr/bin/env node
// GitHub Pages post-build, run after `vite build` (see the build:static script). Pages has no server-side routing, so:
//   * every known route (dist/data/pages.json) gets its own index.html: deep links answer 200 and crawlers see
//     each page's own title, description and canonical URL before any JavaScript runs;
//   * every old path in dist/data/redirects.json (moved lessons) gets a page that redirects at once: Pages cannot send
//     a 301, and Google Search treats an instant meta refresh as a permanent redirect
//     (https://developers.google.com/search/docs/crawling-indexing/301-redirects);
//   * any other path gets 404.html (the app shell, which shows "This page doesn't exist" with noindex);
//   * CNAME when CUSTOM_DOMAIN is set, and .nojekyll.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const DIST = join(root, "dist");
const SITE_URL = (process.env.SITE_URL || "https://learn.sarvaikam.com").replace(/\/$/, "");
const shell = readFileSync(join(DIST, "index.html"), "utf8");
const pages = JSON.parse(readFileSync(join(DIST, "data", "pages.json"), "utf8"));

const TITLES = {
  "/paths": "Learning paths", "/interview-prep": "Interview prep", "/practice": "Practice room",
  "/skills": "Skill map", "/reels": "Reels", "/privacy": "Privacy", "/terms": "Terms", "/contact": "Contact",
};
const attr = (s) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
/** Like seo.ts describeMarkdown: the first prose of a lesson, trimmed to a search-result length. */
function describe(md) {
  const prose = md.split(/\n{2,}/).map((block) => block.trim())
    .filter((block) => block && !/^(#|```|~~~|\||>|!\[|[-*+] |\d+[.)] )/.test(block))[0] ?? "";
  const text = prose.replace(/!\[([^\]]*)]\([^)]*\)/g, "$1").replace(/\[([^\]]*)]\([^)]*\)/g, "$1")
    .replace(/[*_`~]+/g, "").replace(/\s+/g, " ").trim();
  return text.length > 155 ? `${text.slice(0, 152).replace(/\s+\S*$/, "")}…` : text;
}

function page(path, title, description) {
  const url = SITE_URL + path;
  let html = shell
    .replace(/<title>[^<]*<\/title>/, `<title>${attr(title)}</title>`)
    .replace(/(<link rel="canonical" href=")[^"]*"/, `$1${attr(url)}"`)
    .replace(/(<meta property="og:url" content=")[^"]*"/, `$1${attr(url)}"`)
    .replace(/(<meta (?:property="og:title"|name="twitter:title") content=")[^"]*"/g, `$1${attr(title)}"`);
  if (description)
    html = html.replace(/(<meta (?:name="description"|property="og:description"|name="twitter:description") content=")[^"]*"/g, `$1${attr(description)}"`);
  return html;
}

let written = 0;
for (const path of pages) {
  if (path === "/") continue;
  let title = `${TITLES[path] ?? "Learn"} | Sarvaikam`;
  let description = "";
  const lesson = path.match(/^\/topics\/([^/]+)\/([^/]+)$/);
  const topic = path.match(/^\/topics\/([^/]+)$/);
  if (lesson) {
    const l = JSON.parse(readFileSync(join(DIST, "data", "topics", lesson[1], "lessons", `${lesson[2]}.json`), "utf8"));
    title = `${l.title} · ${l.topicName} | Sarvaikam`;
    description = l.exclusive ? "" : describe(l.contentMd);
  } else if (topic) {
    const t = JSON.parse(readFileSync(join(DIST, "data", "topics", `${topic[1]}.json`), "utf8"));
    title = `${t.name} | Sarvaikam`;
    description = t.summary;
  }
  const file = join(DIST, path.slice(1), "index.html");
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, page(path, title, description));
  written++;
}

// Moved lessons: the meta refresh is what search engines follow; the script keeps a #section anchor for readers.
const redirects = JSON.parse(readFileSync(join(DIST, "data", "redirects.json"), "utf8"));
for (const { from, to } of redirects) {
  const url = SITE_URL + to;
  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Moved | Sarvaikam</title>
<link rel="canonical" href="${attr(url)}">
<meta http-equiv="refresh" content="0; url=${attr(url)}">
<script>location.replace(${JSON.stringify(url).replace(/</g, "\\u003c")} + location.hash);</script>
</head>
<body><p>This page has moved to <a href="${attr(url)}">${attr(url)}</a>.</p></body>
</html>
`;
  const file = join(DIST, from.slice(1), "index.html");
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, html);
}

// Unknown paths: the shell renders NotFound, which adds noindex.
writeFileSync(join(DIST, "404.html"), shell);
writeFileSync(join(DIST, ".nojekyll"), "");
if (process.env.CUSTOM_DOMAIN) writeFileSync(join(DIST, "CNAME"), `${process.env.CUSTOM_DOMAIN.trim()}\n`);
if (!existsSync(join(DIST, "sitemap.xml"))) throw new Error("dist/sitemap.xml is missing: run scripts/build-content.mjs first");
console.log(`build-pages: ${written} route pages + ${redirects.length} redirects + 404.html${process.env.CUSTOM_DOMAIN ? ` + CNAME (${process.env.CUSTOM_DOMAIN})` : ""}`);
