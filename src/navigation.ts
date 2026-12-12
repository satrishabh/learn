/**
 * Which navigation item a page belongs to, so the header and the phone tabs show where you are on every page,
 * not only on the five top-level ones.
 *
 * Pages are served with a trailing slash (/practice/), so it is ignored. Topics and lessons sit under Home:
 * a topic can be in many paths but has one category, and categories are listed in the home topic library.
 */
const normalise = (pathname: string) => pathname.replace(/\/+$/, "") || "/";

export function navSection(pathname: string): string {
  const path = normalise(pathname);
  if (path.startsWith("/topics/")) return "/";
  if (path === "/practice") return "/interview-prep";
  return path;
}

/** aria-current for a nav item: "page" on the page itself, "true" on the section a deeper page belongs to. */
export function navCurrent(pathname: string, to: string): "page" | "true" | undefined {
  if (normalise(pathname) === to) return "page";
  return navSection(pathname) === to ? "true" : undefined;
}

/** On a phone these pages live in the More sheet, so the More button is the current tab on them. */
export const MORE_PAGES = ["/skills", "/settings", "/profile", "/login", "/privacy", "/terms", "/contact"];
export const inMoreSheet = (pathname: string) => MORE_PAGES.includes(navSection(pathname));
