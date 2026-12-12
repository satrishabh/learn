// node shots.cjs <distDir> <outDir> <repoRoot>
// Serves a built Sarvaikam Learn dist/ like GitHub Pages and screenshots key pages at desktop and phone width.
const { createServer } = require("node:http");
const { readFileSync, existsSync, statSync, mkdirSync, writeFileSync } = require("node:fs");
const { join, extname } = require("node:path");
const { chromium } = require(join(process.argv[4], "node_modules", "playwright"));

const [dist, out, repo] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".woff2": "font/woff2", ".woff": "font/woff", ".webmanifest": "application/manifest+json" };
const server = createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, "http://x").pathname);
  let file = join(dist, p);
  if (existsSync(file) && statSync(file).isDirectory()) file = join(file, "index.html");
  if (!(existsSync(file) && statSync(file).isFile())) file = join(dist, "404.html");
  res.writeHead(200, { "content-type": types[extname(file)] || "application/octet-stream" });
  res.end(readFileSync(file));
});

const catalog = JSON.parse(readFileSync(join(repo, "content/catalog.json"), "utf8"));
const topic = catalog.flatMap((c) => c.topics).find((t) => t.slug === "kubernetes") || catalog[0].topics[0];
const pages = {
  home: "/",
  paths: "/paths/",
  topic: `/topics/${topic.slug}/`,
  lesson: `/topics/${topic.slug}/${topic.lessons[0].slug}/`,
  practice: "/practice/",
  interview: "/interview-prep/",
  skills: "/skills/",
};
const sizes = { desk: { width: 1280, height: 900 }, phone: { width: 390, height: 844 } };

server.listen(0, async () => {
  const port = server.address().port;
  const browser = await chromium.launch(process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {});
  const metrics = {};
  for (const [sizeName, viewport] of Object.entries(sizes)) {
    const ctx = await browser.newContext({ viewport, reducedMotion: "reduce", colorScheme: process.env.SCHEME || "light" });
    const page = await ctx.newPage();
    for (const [name, path] of Object.entries(pages)) {
      await page.goto(`http://localhost:${port}${path}`, { waitUntil: "networkidle" });
      await page.waitForTimeout(600);
      await page.screenshot({ path: join(out, `${name}-${sizeName}.png`) });
      metrics[`${name}-${sizeName}`] = await page.evaluate(() => ({
        height: document.documentElement.scrollHeight,
        overflowX: document.documentElement.scrollWidth > window.innerWidth,
      }));
    }
    await ctx.close();
  }
  writeFileSync(join(out, "metrics.json"), JSON.stringify(metrics, null, 1));
  console.log(JSON.stringify(metrics));
  await browser.close();
  server.close();
});
