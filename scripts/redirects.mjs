// Moved lessons and topics: content/redirects.json lists { "from": old path, "to": new path } entries. A moved
// lesson also gives its "lessonId" (ids never change when a lesson moves), so the app can move a learner's saved
// progress and bookmarks to the lesson's new topic.
// build-content.mjs rejects a bad list with these checks; build-pages.mjs writes a page at each old path that sends
// readers and search engines on; the app (src/redirects.ts) redirects in-app links to an old path.

const ROUTE = /^\/topics\/[a-z0-9]+(?:-[a-z0-9]+)*(?:\/[a-z0-9]+(?:-[a-z0-9]+)*)?$/;

/**
 * Problems with a redirect list, as messages; empty when the list is good.
 * @param {unknown} redirects the parsed content/redirects.json
 * @param {Set<string>} pages every live topic and lesson path, for example "/topics/java-concurrency/thread-lifecycle-memory-model"
 * @param {Map<string, number>} [lessonIds] the id of the lesson at each live lesson path
 */
export function redirectProblems(redirects, pages, lessonIds = new Map()) {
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
    if (entry.lessonId !== undefined && pages.has(to) && lessonIds.get(to) !== entry.lessonId)
      problems.push(`${at} ${from}: lessonId ${entry.lessonId} is not the id of the lesson at ${to}`);
  }
  return problems;
}
