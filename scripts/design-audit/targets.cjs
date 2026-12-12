// node targets.cjs <distDir> <repoRoot> [outJson]
// Measures every tappable element on key pages at phone width and lists the ones smaller than 44px.
// Inline links inside running text are exempt (WCAG 2.5.8 inline exception), and are counted separately.
const { createServer } = require("node:http");
const { readFileSync, existsSync, statSync, writeFileSync } = require("node:fs");
const { join, extname } = require("node:path");
const [dist, repo, outJson] = process.argv.slice(2);
const { chromium } = require(join(repo, "node_modules", "playwright"));

const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".woff2": "font/woff2", ".woff": "font/woff" };
const server = createServer((req, res) => {
  let file = join(dist, decodeURIComponent(new URL(req.url, "http://x").pathname));
  if (existsSync(file) && statSync(file).isDirectory()) file = join(file, "index.html");
  if (!(existsSync(file) && statSync(file).isFile())) file = join(dist, "404.html");
  res.writeHead(200, { "content-type": types[extname(file)] || "application/octet-stream" });
  res.end(readFileSync(file));
});
const catalog = JSON.parse(readFileSync(join(repo, "content/catalog.json"), "utf8"));
const topic = catalog.flatMap((c) => c.topics).find((t) => t.slug === "kubernetes");
const pages = ["/", "/paths/", `/topics/${topic.slug}/`, `/topics/${topic.slug}/${topic.lessons[0].slug}/`, "/practice/", "/interview-prep/", "/skills/", "/reels/", "/settings/"];

server.listen(0, async () => {
  const port = server.address().port;
  const browser = await chromium.launch(process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {});
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce", hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  const found = new Map();
  let inlineLinks = 0;
  for (const path of pages) {
    await page.goto(`http://localhost:${port}${path}`, { waitUntil: "networkidle" });
    await page.waitForTimeout(400);
    const r = await page.evaluate(() => {
      const sel = 'a[href], button, input:not([type=hidden]), select, textarea, summary, [role=button], [role=tab], [role=link]';
      const out = [];
      let inline = 0;
      for (const el of document.querySelectorAll(sel)) {
        const cs = getComputedStyle(el);
        if (cs.visibility === "hidden" || cs.display === "none") continue;
        // A radio or checkbox inside a label is tapped through its label.
        let target = el;
        if ((el.type === "radio" || el.type === "checkbox") && el.closest("label")) target = el.closest("label");
        const b = target.getBoundingClientRect();
        if (b.width === 0 || b.height === 0) continue;
        if (el.tagName === "A" && cs.display === "inline" && el.closest("p, li, td, figcaption, blockquote")) { inline++; continue; }
        if (b.width >= 44 && b.height >= 44) continue;
        const cls = (target.getAttribute("class") || "").split(/\s+/).filter(Boolean).slice(0, 6).join(".");
        const label = (target.getAttribute("aria-label") || target.textContent || "").trim().replace(/\s+/g, " ").slice(0, 32);
        out.push({ key: `${target.tagName.toLowerCase()}${cls ? "." + cls : ""}`, w: Math.round(b.width), h: Math.round(b.height), label });
      }
      return { out, inline };
    });
    inlineLinks += r.inline;
    for (const t of r.out) {
      const prev = found.get(t.key);
      if (prev) { prev.count++; prev.pages.add(path); }
      else found.set(t.key, { ...t, count: 1, pages: new Set([path]) });
    }
  }
  const rows = [...found.values()].sort((a, b) => Math.min(a.w, a.h) - Math.min(b.w, b.h));
  for (const t of rows) console.log(`${String(t.w).padStart(4)}x${String(t.h).padEnd(4)} ${t.h < 24 || t.w < 24 ? "UNDER-24" : "under-44"}  x${t.count}  "${t.label}"  ${t.key}  ${[...t.pages].join(" ")}`);
  console.log(`\n${rows.length} kinds of target under 44px; ${inlineLinks} inline text links exempt`);
  if (outJson) writeFileSync(outJson, JSON.stringify(rows.map((r) => ({ ...r, pages: [...r.pages] })), null, 1));
  await browser.close();
  server.close();
});
