// Old addresses of moved lessons and topics (content/redirects.json, checked by the content build).

export interface Redirect {
  from: string;
  to: string;
}

/** The new path for an old one, or null. A trailing slash is ignored: GitHub Pages serves /a/b/ for /a/b. */
export function redirectTarget(pathname: string, redirects: readonly Redirect[]): string | null {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  return redirects.find((entry) => entry.from === path)?.to ?? null;
}
