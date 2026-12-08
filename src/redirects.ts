// Old addresses of moved lessons and topics (content/redirects.json, checked by the content build).

export interface Redirect {
  from: string;
  to: string;
  /** Set for a moved lesson: its id, which stays the same in the new topic. */
  lessonId?: number;
}

/** The new path for an old one, or null. A trailing slash is ignored: GitHub Pages serves /a/b/ for /a/b. */
export function redirectTarget(pathname: string, redirects: readonly Redirect[]): string | null {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  return redirects.find((entry) => entry.from === path)?.to ?? null;
}

/**
 * Saved progress and bookmarks name the topic a lesson was in. When a lesson moves, give those records its new
 * topic, so the moved lesson still shows as done or saved. Records for other lessons come back unchanged.
 */
export function withMovedTopics<T extends { lessonId: number; topicSlug: string }>(
  records: T[],
  redirects: readonly Redirect[],
): T[] {
  const topicById = new Map<number, string>();
  for (const entry of redirects)
    if (entry.lessonId !== undefined) topicById.set(entry.lessonId, entry.to.split("/")[2]);
  return records.map((record) => {
    const topic = topicById.get(record.lessonId);
    return topic && topic !== record.topicSlug ? { ...record, topicSlug: topic } : record;
  });
}
