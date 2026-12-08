// Every ```mermaid fence in a lesson must parse and render. Mermaid needs a browser DOM, so this runs
// mermaid's own bundle in headless Chrome (or Edge) and reads the results back from the page.
// Usage: node scripts/check-mermaid.mjs   (set CHROME_PATH to choose the browser)
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const root = resolve(import.meta.dirname, "..");
const lessonsDir = join(root, "content", "lessons");
const bundle = join(root, "node_modules", "mermaid", "dist", "mermaid.min.js");

function markdownFiles(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return markdownFiles(path);
    return entry.name.endsWith(".md") ? [path] : [];
  });
}

const blocks = [];
for (const file of markdownFiles(lessonsDir)) {
  const text = readFileSync(file, "utf8").replace(/\r\n/g, "\n");
  for (const match of text.matchAll(/^```mermaid\n([\s\S]*?)^```\s*$/gm)) {
    const line = text.slice(0, match.index).split("\n").length;
    blocks.push({ where: `${relative(root, file).replaceAll("\\", "/")}:${line}`, source: match[1] });
  }
}
if (blocks.length === 0) {
  console.log("No mermaid diagrams in lessons.");
  process.exit(0);
}
if (!existsSync(bundle)) throw new Error("mermaid is not installed: run npm ci first");

function findBrowser() {
  const candidates = [
    process.env.CHROME_PATH,
    "google-chrome",
    "google-chrome-stable",
    "chromium",
    "chromium-browser",
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  ].filter(Boolean);
  for (const candidate of candidates) {
    try {
      execFileSync(candidate, ["--version"], { stdio: "ignore", timeout: 30_000 });
      return candidate;
    } catch {
      // Edge on Windows prints nothing for --version but still exists; accept a real file path.
      if (candidate.includes("/") && existsSync(candidate)) return candidate;
    }
  }
  throw new Error("No Chrome, Chromium or Edge found: set CHROME_PATH");
}

const work = mkdtempSync(join(tmpdir(), "check-mermaid-"));
try {
  // Escape "<" so diagram text can never close the script element that carries it.
  const data = JSON.stringify(blocks).replace(/</g, "\\u003c");
  const page = `<!doctype html><html><head><meta charset="utf-8"></head><body>
<pre id="results">pending</pre>
<script src="${pathToFileURL(bundle).href}"></script>
<script>
const blocks = ${data};
mermaid.initialize({ startOnLoad: false, securityLevel: "strict" });
(async () => {
  const results = [];
  for (const [index, block] of blocks.entries()) {
    try {
      const parsed = await mermaid.parse(block.source);
      const { svg } = await mermaid.render("check-" + index, block.source);
      results.push({ where: block.where, ok: svg.includes("<svg"), type: parsed.diagramType });
    } catch (error) {
      results.push({ where: block.where, ok: false, error: String((error && error.message) || error) });
    }
  }
  document.getElementById("results").textContent = "RESULTS" + JSON.stringify(results) + "END";
})();
</script></body></html>`;
  const pagePath = join(work, "check.html");
  writeFileSync(pagePath, page);
  const html = execFileSync(
    findBrowser(),
    [
      "--headless=new",
      "--disable-gpu",
      "--no-sandbox",
      "--no-first-run",
      "--allow-file-access-from-files",
      `--user-data-dir=${join(work, "profile")}`,
      "--virtual-time-budget=60000",
      "--dump-dom",
      pathToFileURL(pagePath).href,
    ],
    { encoding: "utf8", maxBuffer: 64 * 1024 * 1024, timeout: 180_000 },
  );
  const found = html.match(/RESULTS([\s\S]*?)END/);
  if (!found) throw new Error("The browser did not finish checking the diagrams");
  const unescape = (text) => text.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
  const results = JSON.parse(unescape(found[1]));
  const failed = results.filter((result) => !result.ok);
  for (const result of results) {
    console.log(`${result.ok ? "ok  " : "FAIL"} ${result.where} ${result.type ?? result.error ?? ""}`);
  }
  if (results.length !== blocks.length || failed.length > 0) {
    console.error(`${failed.length} of ${blocks.length} mermaid diagrams failed`);
    process.exitCode = 1;
  } else {
    console.log(`${blocks.length} mermaid diagram(s) parse and render.`);
  }
} finally {
  rmSync(work, { recursive: true, force: true });
}
