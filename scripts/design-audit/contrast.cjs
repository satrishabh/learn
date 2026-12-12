// node contrast.cjs <distDir> <repoRoot> [outJson]
// Renders key pages in each reachable theme and measures the WCAG contrast of every visible text element
// against the background actually behind it (alpha layers composited). Lists the failures, grouped.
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
const lesson = `/topics/${topic.slug}/${topic.lessons[0].slug}/`;
const appPages = ["/", "/paths/", `/topics/${topic.slug}/`, "/practice/", "/interview-prep/", "/skills/", "/reels/", "/settings/"];
// [label, device scheme, reader theme or null, pages]
const runs = [
  ["light", "light", null, [...appPages, lesson]],
  ["dark", "dark", null, [...appPages, lesson]],
  ["reader White", "light", "day", [lesson, "/settings/"]],
  ["reader Dark", "light", "night", [lesson, "/settings/"]],
  ["reader Paper", "light", "paper", [lesson]],
  ["reader Slate", "light", "slate", [lesson]],
  ["reader White on dark device", "dark", "day", [lesson]],
];

function measure() {
  const parse = (c) => {
    const m = c.match(/rgba?\(([^)]+)\)/);
    if (!m) return null;
    const p = m[1].split(/[\s,/]+/).filter(Boolean).map(Number);
    return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1];
  };
  const over = (top, under) => {
    const a = top[3];
    return [0, 1, 2].map((i) => top[i] * a + under[i] * (1 - a)).concat(1);
  };
  const lum = (c) => c.slice(0, 3).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); })
    .reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  // The background behind an element: composite every ancestor's background colour from the page down.
  function background(el) {
    const chain = [];
    for (let n = el; n && n.nodeType === 1; n = n.parentElement) chain.push(n);
    let bg = [255, 255, 255, 1];
    let image = false;
    for (const n of chain.reverse()) {
      const cs = getComputedStyle(n);
      if (cs.backgroundImage && cs.backgroundImage !== "none" && !/url\(/.test(cs.backgroundImage)) image = true;
      const c = parse(cs.backgroundColor);
      if (c && c[3] > 0) bg = over(c, bg);
      const o = parseFloat(cs.opacity);
      if (o < 1) image = image || false;
    }
    return { bg, image };
  }
  const out = [];
  const seen = new Set();
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let t = walker.nextNode(); t; t = walker.nextNode()) {
    if (!t.textContent.trim()) continue;
    const el = t.parentElement;
    if (!el || seen.has(el)) continue;
    seen.add(el);
    if (el.closest("[aria-hidden=true], .sr-only, script, style, noscript, svg, [disabled], :disabled, mark")) continue;
    const cs = getComputedStyle(el);
    if (cs.visibility === "hidden" || cs.display === "none") continue;
    const box = el.getBoundingClientRect();
    if (box.width < 2 || box.height < 2) continue;
    let opacity = 1;
    for (let n = el; n; n = n.parentElement) opacity *= parseFloat(getComputedStyle(n).opacity);
    if (opacity < 0.05) continue;
    const { bg, image } = background(el);
    let fg = parse(cs.color);
    if (!fg) continue;
    fg = over([fg[0], fg[1], fg[2], fg[3] * opacity], bg);
    const r = ratio(fg, bg);
    const size = parseFloat(cs.fontSize);
    const bold = parseInt(cs.fontWeight, 10) >= 700;
    const large = size >= 24 || (bold && size >= 18.66);
    const need = large ? 3 : 4.5;
    if (r >= need) continue;
    const cls = (el.getAttribute("class") || "").split(/\s+/).filter(Boolean).slice(0, 5).join(".");
    const hex = (c) => "#" + c.slice(0, 3).map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");
    out.push({ key: `${el.tagName.toLowerCase()}${cls ? "." + cls : ""}`, text: t.textContent.trim().slice(0, 36), ratio: +r.toFixed(2), need, fg: hex(fg), bg: hex(bg), image });
  }
  return out;
}

server.listen(0, async () => {
  const port = server.address().port;
  const browser = await chromium.launch(process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {});
  const results = [];
  for (const [label, scheme, reader, pages] of runs) {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, colorScheme: scheme, reducedMotion: "reduce" });
    const page = await ctx.newPage();
    if (reader) await page.addInitScript((t) => localStorage.setItem("sarvaikam.reader.v1", JSON.stringify({ size: 18, font: "sans", theme: t, spacing: "comfortable" })), reader);
    for (const path of pages) {
      await page.goto(`http://localhost:${port}${path}`, { waitUntil: "networkidle" });
      await page.waitForTimeout(300);
      for (const f of await page.evaluate(measure)) results.push({ run: label, path, ...f });
    }
    await ctx.close();
  }
  // Group identical failures (same run, element kind, colours) across pages.
  const groups = new Map();
  for (const r of results) {
    const k = `${r.run}|${r.key}|${r.fg}|${r.bg}`;
    const g = groups.get(k);
    if (g) { g.count++; g.pages.add(r.path); } else groups.set(k, { ...r, count: 1, pages: new Set([r.path]) });
  }
  const rows = [...groups.values()].sort((a, b) => a.run.localeCompare(b.run) || a.ratio - b.ratio);
  for (const g of rows) console.log(`${g.run.padEnd(28)} ${String(g.ratio).padStart(5)}:1 (needs ${g.need})  ${g.fg} on ${g.bg}${g.image ? " [gradient]" : ""}  x${g.count}  "${g.text}"  ${g.key}  ${[...g.pages].join(" ")}`);
  console.log(`\n${rows.length} distinct failures (${results.length} text elements)`);
  if (outJson) writeFileSync(outJson, JSON.stringify(rows.map((r) => ({ ...r, pages: [...r.pages] })), null, 1));
  await browser.close();
  server.close();
});
