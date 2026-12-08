// Moved lessons and topics: content/redirects.json lists { "from": old path, "to": new path } entries.
// build-content.mjs rejects a bad list with these checks; build-pages.mjs writes a page at each old path that sends
// readers and search engines on; the app (src/redirects.ts) redirects in-app links to an old path.

const ROUTE = /^\/topics\/[a-z0-9]+(?:-[a-z0-9]+)*(?:\/[a-z0-9]+(?:-[a-z0-9]+)*)?$/;

/**
 * Problems with a redirect list, as messages; empty when the list is good.
 * @param {unknown} redirects the parsed content/redirects.json
 * @param {Set<string>} pages every live topic and lesson path, for example "/topics/java/thread-lifecycle-memory-model"
 */
export function redirectProblems(redirects, pages) {
  if (!Array.isArray(redirects)) return ["must be a list of { from, to } entries"];
  const problems = [];
  const froms = new Set();
  for (const [i, entry] of redirects.entries()) {
    const at = `[${i}]`;
    const { from, to } = entry ?? {};
    if (typeof from !== "string" || !ROUTE.test(from)) {
      problems.push(`${at} from must be a /topics/<topic> or /topics/<topic>/<lesson> path`);
      continue;
    }
    if (typeof to !== "string" || !ROUTE.test(to)) {
      problems.push(`${at} ${from}: to must be a /topics/<topic> or /topics/<topic>/<lesson> path`);
      continue;
    }
    if (froms.has(from)) problems.push(`${at} ${from} is listed twice`);
    froms.add(from);
    // A redirect must never hide a page that still exists.
    if (pages.has(from)) problems.push(`${at} ${from} is still a live page, so it cannot redirect`);
    if (!pages.has(to)) problems.push(`${at} ${from} redirects to ${to}, which does not exist`);
  }
  return problems;
}
