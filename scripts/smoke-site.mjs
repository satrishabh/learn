// Opens every page of the built site (dist/, after `npm run build:static`) in a real browser before it is deployed,
// and fails if any page doesn't render: no h1, the 404 page, the "couldn't load" panel, or a JavaScript error.
// Lesson and topic pages must show their catalog title as the h1, so a page that renders the wrong data fails too.
// Each page template is also measured: every tap target must be at least 44px on a phone (design-tokens
// dimension.control), and all text must meet WCAG contrast in both light and dark.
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

// WCAG 1.4.3 contrast for every visible text element and input placeholder, against the background actually behind
// it (ancestor backgrounds and opacity composited): 4.5:1, or 3:1 for large text. Measured on the same template
// pages, in light on the desktop tab and in dark on the phone tab, so both themes are covered without extra loads.
// Decorative text is exempt when it is aria-hidden; disabled controls are exempt, as WCAG allows.
function lowContrast() {
  const parse = (c) => {
    const m = c && c.match(/rgba?\(([^)]+)\)/);
    if (!m) return null;
    const p = m[1].split(/[\s,/]+/).filter(Boolean).map(Number);
    return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1];
  };
  const over = (top, under) => [0, 1, 2].map((i) => top[i] * top[3] + under[i] * (1 - top[3])).concat(1);
  const lum = (c) => c.slice(0, 3).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; })
    .reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  // Each element's composited background and opacity are built once from its parent's, so a long lesson costs
  // one style lookup per element instead of one per ancestor per text node.
  const bgs = new Map();
  const opacities = new Map();
  const background = (el) => {
    if (!el || el.nodeType !== 1) return [255, 255, 255, 1];
    if (!bgs.has(el)) {
      const c = parse(getComputedStyle(el).backgroundColor);
      const under = background(el.parentElement);
      bgs.set(el, c && c[3] > 0 ? over(c, under) : under);
    }
    return bgs.get(el);
  };
  const opacity = (el) => {
    if (!el || el.nodeType !== 1) return 1;
    if (!opacities.has(el)) opacities.set(el, parseFloat(getComputedStyle(el).opacity) * opacity(el.parentElement));
    return opacities.get(el);
  };
  const check = (el, color, cs, label) => {
    const bg = background(el);
    const fg = over([color[0], color[1], color[2], color[3] * opacity(el)], bg);
    const size = parseFloat(cs.fontSize);
    const need = size >= 24 || (parseInt(cs.fontWeight, 10) >= 700 && size >= 18.66) ? 3 : 4.5;
    const r = ratio(fg, bg);
    return r < need ? `"${label.slice(0, 30)}" ${r.toFixed(2)}:1` : null;
  };
  const out = new Set();
  const seen = new Set();
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let t = walker.nextNode(); t; t = walker.nextNode()) {
    const el = t.parentElement;
    if (!t.textContent.trim() || !el || seen.has(el)) continue;
    seen.add(el);
    if (el.closest("[aria-hidden=true], .sr-only, script, style, noscript, svg, [disabled], :disabled, mark")) continue;
    const cs = getComputedStyle(el);
    const box = el.getBoundingClientRect();
    if (cs.visibility === "hidden" || cs.display === "none" || box.width < 2 || box.height < 2) continue;
    const color = parse(cs.color);
    const bad = color && opacity(el) >= 0.05 && check(el, color, cs, t.textContent.trim());
    if (bad) out.add(bad);
  }
  for (const el of document.querySelectorAll("input[placeholder], textarea[placeholder]")) {
    if (el.value || el.disabled || el.getBoundingClientRect().width < 2) continue;
    const color = parse(getComputedStyle(el, "::placeholder").color);
    const bad = color && check(el, color, getComputedStyle(el), `placeholder: ${el.placeholder}`);
    if (bad) out.add(bad);
  }
  return [...out];
}

// PW_CHANNEL=chrome uses an installed Chrome instead of the downloaded Chromium (handy locally).
const browser = await chromium.launch(process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {});
const failures = [];
let next = 0;
async function worker() {
  // Reduced motion makes the fade-in reveals finish at once, so contrast is measured on settled text, not mid-fade.
  const page = await browser.newPage({ viewport: DESKTOP, reducedMotion: "reduce" });
  const phone = await browser.newPage({ viewport: PHONE, isMobile: true, hasTouch: true, colorScheme: "dark", reducedMotion: "reduce" });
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
        const light = await page.evaluate(lowContrast);
        if (light.length) errors.push(`low contrast in light: ${light.join(", ")}`);
        const small = await smallTargets(phone, `${origin}${base}${route ? route + "/" : ""}`);
        if (small.length) errors.push(`tap targets under 44px on a phone: ${small.join(", ")}`);
        const dark = await phone.evaluate(lowContrast);
        if (dark.length) errors.push(`low contrast in dark: ${dark.join(", ")}`);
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
