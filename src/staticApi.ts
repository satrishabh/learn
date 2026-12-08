// The static site's data layer (GitHub Pages: no server). It replaces the api calls the learner-facing pages use:
//   content: data/<API path>.json, built from content/ by scripts/build-content.mjs (same JSON the API served)
//   search:  in the browser, over data/search.json
//   learner: progress, bookmarks, reading and learning preferences in this browser's localStorage
// Sign-in, accounts and the admin studio need a server, so the static build hides them.
import { ApiError } from "./api";
import type { api, BookmarkItem, Category, Lesson, ProgressItem, Reel, Topic, TopicSummary, User } from "./api";
import type { LearningPath } from "./learning";
import type { PracticeQuestion } from "./practice";
import type { QuickCheckQuestion } from "./quickCheck";
import type { ReaderPreferences } from "./readerPreferences";
import type { LessonHit } from "./search";
import { withMovedTopics, type Redirect } from "./redirects";
import movedPages from "../content/redirects.json";

const LEARNER_KEY = "sarvaikam.local.learner.v1";
const PROGRESS_KEY = "sarvaikam.local.progress.v1";
const BOOKMARKS_KEY = "sarvaikam.local.bookmarks.v1";

interface LearnerSettings {
  readerPreferences: ReaderPreferences | null;
  learningPreferences: User["learningPreferences"];
}
interface SearchEntry extends Omit<LessonHit, "snippet"> { text: string }

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}
function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    throw new ApiError("This browser could not save that. Check that site storage is allowed.", 0);
  }
}

/** The one learner of a static site: whoever uses this browser. Never signed in, no permissions. */
export function localUser(): User {
  const saved = read<LearnerSettings>(LEARNER_KEY, { readerPreferences: null, learningPreferences: null });
  return {
    id: "local", email: "", name: "there", role: "USER", permissions: [], businessStatus: "NONE",
    organization: "", businessWebsite: "", businessReason: "", reviewNote: "", reviewedAt: null, disabled: false,
    createdAt: "", readerPreferences: saved.readerPreferences ?? null, learningPreferences: saved.learningPreferences ?? null,
  };
}
function saveLearner(change: Partial<LearnerSettings>): User {
  const current = localUser();
  write(LEARNER_KEY, {
    readerPreferences: current.readerPreferences, learningPreferences: current.learningPreferences, ...change,
  } satisfies LearnerSettings);
  return localUser();
}

// Newest first, as the progress service returned them. Records of moved lessons are read under their new topic.
const moved = movedPages as Redirect[];
const progress = () =>
  withMovedTopics(read<ProgressItem[]>(PROGRESS_KEY, []), moved).sort((a, b) => b.completedAt.localeCompare(a.completedAt));
const bookmarks = () =>
  withMovedTopics(read<BookmarkItem[]>(BOOKMARKS_KEY, []), moved).sort((a, b) => b.createdAt.localeCompare(a.createdAt));

/** Lesson search: every word must appear; title matches rank first; snippet marks matches like ts_headline. */
export function searchLessons(entries: SearchEntry[], query: string): LessonHit[] {
  const words = [...new Set(query.toLowerCase().match(/[\p{L}\p{N}][\p{L}\p{N}+#.'-]*/gu) ?? [])]
    .map((w) => w.replace(/[.'-]+$/, ""))
    .filter((w) => w.length > 1);
  if (!words.length) return [];
  const occurrences = (text: string, word: string) => {
    let n = 0;
    for (let i = text.indexOf(word); i >= 0 && n < 20; i = text.indexOf(word, i + word.length)) n++;
    return n;
  };
  const hits: { entry: SearchEntry; score: number }[] = [];
  for (const entry of entries) {
    const title = entry.title.toLowerCase();
    const text = entry.text.toLowerCase();
    if (!words.every((w) => title.includes(w) || text.includes(w))) continue;
    const score = words.reduce((sum, w) => sum + (title.includes(w) ? 25 : 0) + occurrences(text, w), 0);
    hits.push({ entry, score });
  }
  hits.sort((a, b) => b.score - a.score || a.entry.id - b.entry.id);
  return hits.slice(0, 20).map(({ entry: { text, ...hit } }) => ({ ...hit, snippet: hit.exclusive ? null : snippet(text, words) }));
}
function snippet(text: string, words: string[]): string {
  const tokens = text.split(" ");
  const matches = (token: string) => words.some((w) => token.toLowerCase().includes(w));
  const first = Math.max(0, tokens.findIndex(matches));
  const start = Math.max(0, first - 8);
  return tokens.slice(start, start + 28).map((t) => (matches(t) ? `\u0002${t}\u0003` : t)).join(" ");
}

/** The api calls the learner-facing pages make, answered without a server. */
export function createStaticApi(base: string): Partial<typeof api> {
  const cache = new Map<string, Promise<unknown>>();
  const data = <T,>(path: string): Promise<T> => {
    let pending = cache.get(path) as Promise<T> | undefined;
    if (!pending) {
      pending = fetch(`${base}data/${path}.json`).then(
        async (res) => {
          if (!res.ok) throw new ApiError(res.status === 404 ? "Not found" : `Request failed (${res.status})`, res.status);
          return (await res.json()) as T;
        },
        () => { throw new ApiError("You appear to be offline. Check your connection and try again.", 0); },
      );
      cache.set(path, pending);
      pending.catch(() => cache.delete(path));
    }
    return pending;
  };
  const enc = encodeURIComponent;
  return {
    categories: () => data<Category[]>("categories"),
    topic: (slug) => data<Topic>(`topics/${enc(slug)}`),
    lesson: (topic, lesson) => data<Lesson>(`topics/${enc(topic)}/lessons/${enc(lesson)}`),
    // A lesson without a quick check has no file; the API answered those with an empty list.
    quickCheck: (topic, lesson) =>
      data<QuickCheckQuestion[]>(`topics/${enc(topic)}/lessons/${enc(lesson)}/quick-check`).catch((error: unknown) => {
        if (error instanceof ApiError && error.status === 404) return [];
        throw error;
      }),
    paths: () => data<LearningPath[]>("paths"),
    practiceQuestions: () => data<PracticeQuestion[]>("practice"),
    reels: () => data<Reel[]>("reels"),
    search: async (q) => {
      const needle = q.trim().toLowerCase();
      if (!needle) return [];
      const topics: TopicSummary[] = (await data<Category[]>("categories")).flatMap((c) => c.topics);
      return topics.filter((t) => t.name.toLowerCase().includes(needle) || t.summary.toLowerCase().includes(needle)).slice(0, 20);
    },
    searchLessons: async (q) => searchLessons(await data<SearchEntry[]>("search"), q),
    assets: async () => [],

    me: async () => localUser(),
    updateReaderPreferences: async (prefs) => saveLearner({ readerPreferences: prefs }),
    updateLearningPreferences: async (prefs) => saveLearner({ learningPreferences: prefs }),

    myProgress: async () => progress(),
    topicProgress: async (slug) => ({ completedLessonIds: progress().filter((p) => p.topicSlug === slug).map((p) => p.lessonId) }),
    complete: async (lessonId, topicSlug) => {
      const all = progress();
      if (!all.some((p) => p.lessonId === lessonId)) write(PROGRESS_KEY, [{ lessonId, topicSlug, completedAt: new Date().toISOString() }, ...all]);
    },
    uncomplete: async (lessonId) => write(PROGRESS_KEY, progress().filter((p) => p.lessonId !== lessonId)),
    bookmarks: async () => bookmarks(),
    bookmark: async (lessonId, topicSlug) => {
      const all = bookmarks();
      if (!all.some((b) => b.lessonId === lessonId)) write(BOOKMARKS_KEY, [{ lessonId, topicSlug, createdAt: new Date().toISOString() }, ...all]);
    },
    unbookmark: async (lessonId) => write(BOOKMARKS_KEY, bookmarks().filter((b) => b.lessonId !== lessonId)),
  };
}
