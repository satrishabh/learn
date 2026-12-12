// node states.cjs <distDir> <repoRoot> <outDir>
// Forces loading (data held for 4s) and error (data requests fail) on key pages at phone width and screenshots them.
const { createServer } = require("node:http");
const { readFileSync, existsSync, statSync, mkdirSync, writeFileSync } = require("node:fs");
const { join, extname } = require("node:path");
const [dist, repo, out] = process.argv.slice(2);
const { chromium } = require(join(repo, "node_modules", "playwright"));
mkdirSync(out, { recursive: true });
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
const pages = { home: "/", paths: "/paths/", topic: `/topics/${topic.slug}/`, lesson: `/topics/${topic.slug}/${topic.lessons[0].slug}/`, practice: "/practice/", interview: "/interview-prep/", skills: "/skills/", reels: "/reels/" };

server.listen(0, async () => {
  const port = server.address().port;
  const browser = await chromium.launch(process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {});
  const notes = {};
  for (const mode of ["loading", "error"]) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce" });
    await ctx.route("**/sw.js", (r) => r.abort());
    await ctx.route("**/data/**", async (r) => {
      if (mode === "error") return r.abort("failed");
      await new Promise((ok) => setTimeout(ok, 4000));
      return r.continue();
    });
    const page = await ctx.newPage();
    for (const [name, path] of Object.entries(pages)) {
      await page.goto(`http://localhost:${port}${path}`, { waitUntil: "domcontentloaded" });
      await page.waitForTimeout(mode === "loading" ? 600 : 2500);
      await page.screenshot({ path: join(out, `${mode}-${name}.png`) });
      notes[`${mode}-${name}`] = await page.evaluate(() => {
        const main = document.querySelector("main") || document.body;
        return {
          busy: !!document.querySelector('[aria-busy="true"], [role="status"]'),
          alert: [...document.querySelectorAll('[role="alert"]')].map((a) => a.textContent.trim().slice(0, 80)),
          retry: [...document.querySelectorAll("button")].some((b) => /try again|retry|reload/i.test(b.textContent)),
          text: main.innerText.replace(/\s+/g, " ").trim().slice(0, 140),
        };
      });
    }
    await ctx.close();
  }
  writeFileSync(join(out, "notes.json"), JSON.stringify(notes, null, 1));
  for (const [k, v] of Object.entries(notes)) console.log(`${k.padEnd(18)} busy:${v.busy ? "y" : "-"} retry:${v.retry ? "y" : "-"} alert:${v.alert.length ? JSON.stringify(v.alert[0]) : "-"} | ${v.text}`);
  await browser.close();
  server.close();
});
