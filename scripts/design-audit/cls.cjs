// node cls.cjs <distDir> <repoRoot>
// Cumulative Layout Shift while each page loads its data over a slow connection (data held 1.5s).
// Lower is better; Google's "good" threshold is 0.1.
const { createServer } = require("node:http");
const { readFileSync, existsSync, statSync } = require("node:fs");
const { join, extname } = require("node:path");
const [dist, repo] = process.argv.slice(2);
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
const pages = { topic: `/topics/${topic.slug}/`, practice: "/practice/", lesson: `/topics/${topic.slug}/${topic.lessons[0].slug}/`, paths: "/paths/", skills: "/skills/" };

server.listen(0, async () => {
  const port = server.address().port;
  const browser = await chromium.launch(process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {});
  for (const [size, viewport] of [["phone", { width: 390, height: 844 }], ["desktop", { width: 1280, height: 800 }]]) {
    const ctx = await browser.newContext({ viewport, reducedMotion: "reduce" });
    await ctx.route("**/sw.js", (r) => r.abort());
    await ctx.route("**/data/**", async (r) => { await new Promise((ok) => setTimeout(ok, 1500)); return r.continue(); });
    await ctx.addInitScript(() => {
      window.__cls = 0;
      new PerformanceObserver((list) => { for (const e of list.getEntries()) if (!e.hadRecentInput) window.__cls += e.value; })
        .observe({ type: "layout-shift", buffered: true });
    });
    const page = await ctx.newPage();
    const row = [];
    for (const [name, path] of Object.entries(pages)) {
      await page.goto(`http://localhost:${port}${path}`, { waitUntil: "domcontentloaded" });
      await page.waitForTimeout(3500);
      row.push(`${name} ${(await page.evaluate(() => window.__cls)).toFixed(3)}`);
    }
    console.log(`${size.padEnd(8)} ${row.join("   ")}`);
    await ctx.close();
  }
  await browser.close();
  server.close();
});
