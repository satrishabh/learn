// Opens every page of the built site (dist/, after `npm run build:static`) in a real browser before it is deployed,
// and fails if any page doesn't render: no h1, the 404 page, the "couldn't load" panel, or a JavaScript error.
// Lesson and topic pages must show their catalog title as the h1, so a page that renders the wrong data fails too.
// Each page is also measured at phone width: every tap target must be at least 44px (design-tokens dimension.control).
//   npm i --no-save playwright && npx playwright install chromium && node scripts/smoke-site.mjs
// The routes come from dist/sitemap.xml; BASE_PATH (default "/") is where the site is served, as in the build.
import { createServer } from "node:http";
import { readFileSync, existsSync, statSync, appendFileSync } from "node:fs";
import { join, resolve, extname } from "node:path";
import { chromium } from "playwright";

const root = resolve(import.meta.dirname, "..");
const dist = join(root, "dist");
const base = process.env.BASE_PATH || "/";
const catalog = JSON.parse(readFileSync(join(root, "content/catalog.json"), "utf8"));
const titles = new Map();
for (const c of catalog) for (const t of c.topics) {
  titles.set(`topics/${t.slug}`, t.name);
  for (const l of t.lessons) titles.set(`topics/${t.slug}/${l.slug}`, l.title);
}

// A static server that behaves like GitHub Pages: /path/ serves path/index.html, unknown paths get 404.html.
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".webmanifest": "application/manifest+json", ".xml": "application/xml", ".woff2": "font/woff2" };
const server = createServer((req, res) => {
  let path = decodeURIComponent(new URL(req.url, "http://x").pathname);
  if (!path.startsWith(base)) { res.writeHead(404); return res.end(); }
  path = path.slice(base.length);
  let file = join(dist, path);
  if (existsSync(file) && statSync(file).isDirectory()) file = join(file, "index.html");
  const found = existsSync(file) && statSync(file).isFile();
  if (!found) file = join(dist, "404.html");
  res.writeHead(found ? 200 : 404, { "content-type": types[extname(file)] ?? "application/octet-stream" });
  res.end(readFileSync(file));
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const origin = `http://127.0.0.1:${server.address().port}`;

const sitemap = readFileSync(join(dist, "sitemap.xml"), "utf8");
const routes = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]).pathname.replace(/^\//, "").replace(/\/$/, ""));
console.log(`checking ${routes.length} pages`);

// A normal run takes under two minutes. If the browser hangs, fail fast and say how far it got,
// instead of sitting silent until the job's own timeout.
let done = 0;
const LIMIT_MINUTES = 8;
const watchdog = setTimeout(() => {
  console.log(`gave up after ${LIMIT_MINUTES} minutes with ${done} of ${routes.length} pages checked; the browser is probably stuck, so re-run the job`);
  process.exit(1);
}, LIMIT_MINUTES * 60_000);

// Tap targets on a phone must be at least 44px in both directions. Exempt: links inside running text (WCAG 2.5.8
// allows inline targets), elements that are visually hidden until focused (the skip link), and anything marked
// data-small-target-ok with a reason. Lesson pages share one template, so only the first lesson of each topic is
// measured; every other page is measured. Checking all 400+ pages at phone width doubled the run time.
const PHONE = { width: 390, height: 844 };
const DESKTOP = { width: 1280, height: 720 };
const isLesson = (route) => /^topics\/[^/]+\/[^/]+$/.test(route);
const measured = new Set();
const topicsSeen = new Set();
for (const route of routes) {
  if (!isLesson(route)) measured.add(route);
  else if (!topicsSeen.has(route.split("/")[1])) {
    topicsSeen.add(route.split("/")[1]);
    measured.add(route);
  }
}
console.log(`measuring tap targets at phone width on ${measured.size} of them`);
async function smallTargets(phone, url) {
  await phone.goto(url, { waitUntil: "domcontentloaded" });
  await phone.locator("h1").first().waitFor({ state: "attached", timeout: 20_000 }); // the page's data has loaded
  return phone.evaluate(() => {
    const out = [];
    for (const el of document.querySelectorAll('a[href], button, input:not([type=hidden]), select, textarea, summary, [role=button], [role=tab]')) {
      const cs = getComputedStyle(el);
      if (cs.display === "none" || cs.visibility === "hidden" || el.closest("[data-small-target-ok], [aria-hidden=true], [inert]")) continue;
      const target = (el.type === "radio" || el.type === "checkbox") && el.closest("label") ? el.closest("label") : el;
      const box = target.getBoundingClientRect();
      if (box.width <= 1 || box.height <= 1) continue; // hidden until focused
      if (el.tagName === "A" && cs.display === "inline" && el.closest("p, li, td, figcaption, blockquote")) continue;
      if (box.width >= 44 && box.height >= 44) continue;
      const name = (target.getAttribute("aria-label") || target.textContent || target.tagName).trim().replace(/\s+/g, " ").slice(0, 40);
      out.push(`"${name}" ${Math.round(box.width)}x${Math.round(box.height)}`);
    }
    return out;
  });
}

// PW_CHANNEL=chrome uses an installed Chrome instead of the downloaded Chromium (handy locally).
const browser = await chromium.launch(process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {});
const failures = [];
let next = 0;
async function worker() {
  const page = await browser.newPage({ viewport: DESKTOP });
  const phone = await browser.newPage({ viewport: PHONE, isMobile: true, hasTouch: true });
  await phone.context().route("**/sw.js", (r) => r.abort());
  // Don't let the offline service worker or analytics affect the check.
  await page.context().route("**/sw.js", (r) => r.abort());
  while (next < routes.length) {
    const route = routes[next++];
    const errors = [];
    const onError = (e) => errors.push(e.message);
    page.on("pageerror", onError);
    try {
      await page.goto(`${origin}${base}${route ? route + "/" : ""}`, { waitUntil: "domcontentloaded" });
      // The h1 appears once the page's data has loaded; the skeleton has none.
      const h1 = (await page.locator("h1").first().textContent({ timeout: 20_000 }))?.replace(/\s+/g, " ").trim() ?? "";
      const body = await page.locator("body").innerText();
      const want = titles.get(route);
      if (/This page doesn.t exist/.test(h1)) errors.push("rendered the 404 page");
      if (/couldn.t load/.test(body)) errors.push("showed the couldn't-load panel");
      if (want && h1 !== want.replace(/\s+/g, " ")) errors.push(`h1 is "${h1}", expected "${want}"`);
      if (!h1) errors.push("no h1");
      if (measured.has(route)) {
        const small = await smallTargets(phone, `${origin}${base}${route ? route + "/" : ""}`);
        if (small.length) errors.push(`tap targets under 44px on a phone: ${small.join(", ")}`);
      }
    } catch (e) {
      errors.push(String(e.message ?? e).split("\n")[0]);
    }
    page.off("pageerror", onError);
    if (errors.length) failures.push(`/${route}: ${errors.join("; ")}`);
    if (++done % 100 === 0) console.log(`${done} checked`);
  }
  await page.close();
  await phone.close();
}
await Promise.all(Array.from({ length: 6 }, worker));
clearTimeout(watchdog);
await browser.close();
server.close();

console.log(`${routes.length - failures.length} of ${routes.length} pages rendered correctly`);
for (const f of failures) console.log(`FAIL ${f}`);
if (process.env.GITHUB_STEP_SUMMARY) {
  appendFileSync(process.env.GITHUB_STEP_SUMMARY, `## Site smoke test\n\n${routes.length - failures.length} of ${routes.length} pages rendered correctly.\n\n` + failures.map((f) => `- **FAIL** ${f}\n`).join(""));
}
if (failures.length) process.exit(1);
