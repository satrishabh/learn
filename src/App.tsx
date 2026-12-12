import { lazy, ReactNode, Suspense, useEffect, useRef, useState } from "react";
import { Link, Navigate, NavLink, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "./auth";
import { can } from "./api";
import { SITE_URL, STATIC_SITE } from "./site";
import { goalStore } from "./engagement";
import { followPath } from "./learning";
import { redirectTarget, type Redirect } from "./redirects";
import movedPages from "../content/redirects.json";
import { applyPageMeta, defaultDescription } from "./seo";
import Icon from "./components/Icon";
import MobileSheet from "./components/MobileSheet";
import HomePage from "./pages/HomePage";
import LegalPage from "./pages/LegalPage";
const AdminPage = lazy(() => import("./pages/AdminPage"));
const InterviewPrepPage = lazy(() => import("./pages/InterviewPrepPage"));
const LessonPage = lazy(() => import("./pages/LessonPage"));
const LoginPage = lazy(() => import("./pages/LoginPage"));
const SkillsPage = lazy(() => import("./pages/SkillsPage"));
const TopicPage = lazy(() => import("./pages/TopicPage"));
const ProfilePage = lazy(() => import("./pages/ProfilePage"));
const SettingsPage = lazy(() => import("./pages/SettingsPage"));
const BusinessAccessPage = lazy(() =>
  import("./pages/ProfilePage").then((module) => ({
    default: module.BusinessAccessPage,
  })),
);
const UsersPage = lazy(() => import("./pages/UsersPage"));
const PathsPage = lazy(() => import("./pages/PathsPage"));
const PracticePage = lazy(() => import("./pages/PracticePage"));
const ReelsPage = lazy(() => import("./pages/ReelsPage"));

// Captured before any page replaces it with its own description.
const SITE_DESCRIPTION = defaultDescription();

const navigation = [
  { to: "/", name: "Overview", icon: "book" },
  { to: "/paths", name: "Learning paths", icon: "layers" },
  { to: "/reels", name: "Reels", icon: "play" },
  { to: "/interview-prep", name: "Interview prep", icon: "target" },
  { to: "/skills", name: "My skills", icon: "chart" },
];
export default function App() {
  const { user, ready, logout, signedOutCount } = useAuth();
  // The account's onboarding choices follow the learner to every device they sign in on.
  useEffect(() => {
    const chosen = user?.learningPreferences;
    if (!chosen) return;
    followPath(chosen.path);
    goalStore.set(chosen.dailyGoal);
  }, [user?.id, user?.learningPreferences?.path, user?.learningPreferences?.dailyGoal]);
  const [open, setOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  // Sign-out always completes locally; the person who chose it goes home.
  const signOut = () => {
    setOpen(false);
    navigate("/", { replace: true });
    void logout();
  };
  // A sign-out in another tab only moves this tab off pages that need an account.
  useEffect(() => {
    if (signedOutCount > 0 && /^\/(profile|admin)(\/|$)/.test(location.pathname)) navigate("/", { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signedOutCount]);
  const isReader = /^\/topics\/[^/]+\/[^/]+\/?$/.test(location.pathname);
  const isReels = location.pathname === "/reels";
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  useEffect(() => {
    const viewport = window.visualViewport;
    const measure = () => {
      const editing = document.activeElement?.matches(
        'input, textarea, [contenteditable="true"]',
      );
      setKeyboardOpen(
        !!editing && !!viewport && window.innerHeight - viewport.height > 150,
      );
    };
    viewport?.addEventListener("resize", measure);
    document.addEventListener("focusin", measure);
    document.addEventListener("focusout", measure);
    const resize = () => {
      if (window.innerWidth >= 1024) setOpen(false);
      measure();
    };
    window.addEventListener("resize", resize);
    return () => {
      viewport?.removeEventListener("resize", measure);
      document.removeEventListener("focusin", measure);
      document.removeEventListener("focusout", measure);
      window.removeEventListener("resize", resize);
    };
  }, []);
  // Title, canonical URL and share metadata follow the path only: jumping to a #section keeps a lesson's own.
  useEffect(() => {
    const title =
      (
        {
          "/": "Learn. Build. Prepare.",
          "/paths": "Learning paths",
          "/reels": "Reels",
          "/skills": "Skill map",
          "/practice": "Practice room",
          "/interview-prep": "Interview prep",
          "/privacy": "Privacy",
          "/terms": "Terms",
          "/contact": "Contact",
          "/profile": "Your profile",
          "/profile/business": "Business access",
          "/login": "Sign in",
          "/admin": "Content studio",
          "/admin/users": "Profile management",
        } as Record<string, string>
      )[location.pathname] ?? "Learn";
    document.title = `${title} | Sarvaikam`;
    // One canonical URL per page (no query or hash), so shared and tracked links don't split search ranking.
    const canonical = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    // The static site may be served from a sub-path (<owner>.github.io/learn): canonical URLs name the public site.
    const url = new URL(location.pathname, STATIC_SITE ? SITE_URL : window.location.origin).href;
    if (canonical) canonical.href = url;
    // Site defaults; a page with its own content (a lesson) replaces them once it has loaded.
    applyPageMeta({ title: document.title, description: SITE_DESCRIPTION, url, structuredData: null });
  }, [location.pathname]);
  useEffect(() => {
    setOpen(false);
    if (location.hash) {
      let target = location.hash.slice(1);
      try {
        target = decodeURIComponent(target);
      } catch {
        /* Keep malformed fragment text inert. */
      }
      const find = () => {
        const element = document.getElementById(target);
        if (element) {
          element.scrollIntoView();
          return true;
        }
        return false;
      };
      if (find()) return;
      const observer = new MutationObserver(() => {
        if (find()) observer.disconnect();
      });
      observer.observe(document.body, { childList: true, subtree: true });
      const timer = window.setTimeout(() => observer.disconnect(), 10_000);
      return () => {
        observer.disconnect();
        window.clearTimeout(timer);
      };
    }
    window.scrollTo(0, 0);
  }, [location.pathname, location.hash]);
  // After client-side navigation, move focus to the page and announce its heading, as a full page load would.
  // Routes without a fixed title (lessons, topics) take their tab title from that heading.
  const mainRef = useRef<HTMLElement>(null);
  const firstRoute = useRef(true);
  const [announcement, setAnnouncement] = useState("");
  useEffect(() => {
    if (firstRoute.current) {
      firstRoute.current = false;
      return;
    }
    const main = mainRef.current;
    if (!main) return;
    if (!location.hash) main.focus({ preventScroll: true });
    let done = false;
    const announce = () => {
      const heading = main.querySelector("h1")?.textContent?.trim();
      if (!heading) return false;
      done = true;
      setAnnouncement(heading);
      if (document.title === "Learn | Sarvaikam") document.title = `${heading} | Sarvaikam`;
      return true;
    };
    const observer = new MutationObserver(() => {
      if (announce()) observer.disconnect();
    });
    // Wait a tick so a reused page (lesson to lesson) has cleared its previous heading.
    const start = window.setTimeout(() => {
      if (!announce()) observer.observe(main, { childList: true, subtree: true, characterData: true });
    }, 0);
    const giveUp = window.setTimeout(() => {
      observer.disconnect();
      if (!done) setAnnouncement(document.title.replace(/ \| Sarvaikam$/, ""));
    }, 5000);
    return () => {
      observer.disconnect();
      window.clearTimeout(start);
      window.clearTimeout(giveUp);
    };
  }, [location.pathname]);
  const links = (
    <>
      {navigation.map((item) => (
        <NavLink
          key={item.to}
          end={item.to === "/"}
          to={item.to}
          className="workspace-nav"
        >
          <Icon name={item.icon} className="h-4 w-4" />
          {item.name}
        </NavLink>
      ))}
      {can(user, "content.manage") && (
        <NavLink to="/admin" end className="workspace-nav">
          Content studio
        </NavLink>
      )}
      {can(user, "candidates.view") && (
        <NavLink to="/admin/users" className="workspace-nav">
          People
        </NavLink>
      )}
    </>
  );
  return (
    <div
      className={`app-shell flex min-h-screen flex-col ${isReader ? "is-reader" : ""} ${isReels ? "is-reels" : ""}`}
    >
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-surface focus:p-3"
      >
        Skip to content
      </a>
      <header className="app-header sticky top-0 z-30 bg-surface/85 saturate-150 backdrop-blur-xl">
        <div className="app-header-inner mx-auto flex min-h-[76px] max-w-[1240px] items-center gap-5 px-5 sm:px-8">
          <Link
            to="/"
            aria-label="Sarvaikam home"
            className="mr-auto flex min-h-11 shrink-0 items-center gap-3 lg:mr-3"
          >
            <svg viewBox="0 0 40 40" fill="none" aria-hidden="true" className="h-8 w-8 text-brand">
              <path d="M7 25 17 7l5 9-7 12H7Zm13 6 9-15 5 9-4 6H20Z" fill="currentColor" />
              <circle cx="30" cy="8" r="3" fill="currentColor" />
            </svg>
            <span className="flex items-baseline gap-2 text-title font-semibold tracking-heading">
              Sarvaikam
              <span className="text-caption font-medium text-muted">Learn</span>
            </span>
          </Link>
          <nav
            aria-label="Main navigation"
            className="hidden flex-1 flex-wrap items-center gap-1 lg:flex"
          >
            {links}
          </nav>
          <div className="flex items-center gap-2">
            {/* Desktop only: on small screens Settings lives in the More sheet. */}
            <NavLink to="/settings" className="workspace-nav hidden lg:inline-flex">
              Settings
            </NavLink>
            {STATIC_SITE ? null : !ready ? (
              // Holds the account slot's size while the session check runs, so "Sign in" never flashes.
              <span className="block h-10 w-10 sm:w-36" aria-hidden="true" />
            ) : user ? (
              <NavLink
                to="/profile"
                className="workspace-nav"
                aria-label="Your account"
              >
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-accent-soft text-accent">
                  {user.name.charAt(0).toUpperCase()}
                </span>
                <span className="hidden sm:inline">My account</span>
              </NavLink>
            ) : (
              <Link to="/login" className="btn px-4">
                Sign in
              </Link>
            )}
            <button
              className={`btn-quiet px-2 lg:hidden ${isReader ? "" : "hidden"}`}
              aria-label={open ? "Close navigation" : "Open navigation"}
              aria-expanded={open}
              aria-controls="mobile-nav"
              aria-haspopup="dialog"
              onClick={() => setOpen(!open)}
            >
              <Icon name={open ? "close" : "menu"} />
            </button>
          </div>
        </div>
      </header>
      <MobileSheet
        id="mobile-nav"
        open={open}
        title="Your learning workspace"
        onClose={() => setOpen(false)}
      >
        <p className="mb-5 text-callout text-muted">
          {STATIC_SITE
            ? "Learn at your pace. Your progress is saved in this browser."
            : user
              ? `Signed in as ${user.name}`
              : "Learn at your pace. Sign in to save progress."}
        </p>
        <nav aria-label="Mobile navigation" className="grid gap-1">
          {links}
          <NavLink to="/practice" className="workspace-nav">
            <Icon name="play" className="h-4 w-4" />
            Practice room
          </NavLink>
          {!STATIC_SITE && (
            <NavLink to={user ? "/profile" : "/login"} className="workspace-nav">
              <Icon name="user" className="h-4 w-4" />
              {user ? "Your account & access" : "Sign in or register"}
            </NavLink>
          )}
          <NavLink to="/settings" className="workspace-nav">
            <Icon name="menu" className="h-4 w-4" />
            Settings
          </NavLink>
        </nav>
        <div className="mt-6 border-t border-line pt-5 text-callout">
          <p className="font-semibold">Learning details</p>
          <p className="mt-2 text-muted">
            {STATIC_SITE
              ? "Lesson completion, bookmarks, settings and practice drafts are saved in this browser only. Clearing this site's data removes them."
              : "Your lesson completion is saved to your account. Practice drafts stay in this browser."}
          </p>
          {user && !STATIC_SITE && (
            <button
              className="outline-btn mt-5"
              onClick={signOut}
            >
              Sign out
            </button>
          )}
        </div>
      </MobileSheet>
      <p className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {announcement}
      </p>
      <main
        id="main-content"
        ref={mainRef}
        tabIndex={-1}
        className={"app-main outline-none mx-auto w-full max-w-[1240px] flex-1 px-5 py-9 sm:px-8 sm:py-12" /* allow-no-outline: the skip link focuses main from code; it is never a Tab stop */}
      >
        <Suspense
          fallback={
            <div role="status" className="space-y-5 py-8">
              <p className="text-callout text-muted">Loading your workspace…</p>
              <div className="skeleton h-12 w-2/3" />
              <div className="skeleton h-48" />
            </div>
          }
        >
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/paths" element={<PathsPage />} />
            <Route path="/reels" element={<ReelsPage />} />
            <Route path="/interview-prep" element={<InterviewPrepPage />} />
            <Route path="/practice" element={<PracticePage />} />
            <Route path="/skills" element={<SkillsPage />} />
            <Route path="/topics/:topicSlug" element={<Moved><TopicPage /></Moved>} />
            <Route
              path="/topics/:topicSlug/:lessonSlug"
              element={<Moved><LessonPage /></Moved>}
            />
            <Route path="/settings" element={<SettingsPage />} />
            {STATIC_SITE ? (
              // Accounts and the content studio need a server; old links land on the home page.
              ["/login", "/admin", "/admin/users", "/profile", "/profile/business"].map((path) => (
                <Route key={path} path={path} element={<Navigate to="/" replace />} />
              ))
            ) : (
              <>
                <Route path="/login" element={<LoginPage />} />
                <Route path="/admin" element={<AdminPage />} />
                <Route path="/profile" element={<ProfilePage />} />
                <Route path="/profile/business" element={<BusinessAccessPage />} />
                <Route path="/admin/users" element={<UsersPage />} />
              </>
            )}
            <Route path="/privacy" element={<LegalPage kind="privacy" />} />
            <Route path="/terms" element={<LegalPage kind="terms" />} />
            <Route path="/contact" element={<LegalPage kind="contact" />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </Suspense>
      </main>
      {!isReader && !isReels && (
        <nav
          aria-label="Mobile primary navigation"
          className={`mobile-tabs ${keyboardOpen ? "keyboard-open" : ""}`}
        >
          {/* Skills lives in the More sheet; Reels takes the slot Prep used to have. */}
          {[
            { to: "/", label: "Home", icon: "book" },
            { to: "/paths", label: "Paths", icon: "layers" },
            { to: "/reels", label: "Reels", icon: "play" },
            { to: "/interview-prep", label: "Prep", icon: "target" },
          ].map((item) => (
            <Link
              key={item.to}
              to={item.to}
              aria-current={
                (
                  item.to === "/interview-prep"
                    ? location.pathname === item.to ||
                      location.pathname === "/practice"
                    : location.pathname === item.to
                )
                  ? "page"
                  : undefined
              }
            >
              <Icon name={item.icon} className="h-5 w-5" />
              <span>{item.label}</span>
            </Link>
          ))}
          <button
            onClick={() => setOpen(true)}
            aria-label="More workspace options"
            aria-haspopup="dialog"
          >
            <Icon name="menu" className="h-5 w-5" />
            <span>More</span>
          </button>
        </nav>
      )}
      <footer className="app-footer mt-10 border-t border-line bg-surface">
        <div className="mx-auto flex max-w-[1240px] flex-wrap items-center justify-between gap-7 px-5 py-9 sm:px-8">
          <div>
            <Link to="/" className="flex items-center gap-2 font-semibold">
              <svg viewBox="0 0 40 40" fill="none" aria-hidden="true" className="h-6 w-6 text-brand">
                <path d="M7 25 17 7l5 9-7 12H7Zm13 6 9-15 5 9-4 6H20Z" fill="currentColor" />
                <circle cx="30" cy="8" r="3" fill="currentColor" />
              </svg>
              Sarvaikam
            </Link>
            <p className="mt-2 text-caption text-muted">
              Build understanding. Practise deliberately. Keep moving.
            </p>
          </div>
          <nav
            aria-label="Footer navigation"
            className="flex flex-wrap gap-x-6 gap-y-3 text-callout text-muted"
          >
            <Link className="hover:text-accent" to="/paths">
              Learning paths
            </Link>
            <Link className="hover:text-accent" to="/interview-prep">
              Interview prep
            </Link>
            <Link className="hover:text-accent" to="/practice">
              Practice room
            </Link>
            <Link className="hover:text-accent" to="/privacy">
              Privacy
            </Link>
            <Link className="hover:text-accent" to="/terms">
              Terms
            </Link>
            <Link className="hover:text-accent" to="/contact">
              Contact
            </Link>
            {STATIC_SITE ? null : user ? (
              <button
                onClick={signOut}
                className="hover:text-accent"
              >
                Sign out
              </button>
            ) : (
              <Link
                className="hover:text-accent"
                to="/login?mode=register&account=business"
              >
                For businesses
              </Link>
            )}
          </nav>
        </div>
      </footer>
    </div>
  );
}

/** Unknown routes. nginx already answers them with HTTP 404; this keeps them out of search indexes too. */
// Old addresses of moved lessons and topics (content/redirects.json) open the new page, keeping any #section.
// Bundled rather than fetched, so an old link never shows "not found" first.
function Moved({ children }: { children: ReactNode }) {
  const location = useLocation();
  const to = redirectTarget(location.pathname, movedPages as Redirect[]);
  if (!to) return <>{children}</>;
  return <Navigate to={{ pathname: to, search: location.search, hash: location.hash }} replace />;
}

function NotFound() {
  useEffect(() => {
    const robots = document.createElement("meta");
    robots.name = "robots";
    robots.content = "noindex";
    document.head.appendChild(robots);
    return () => robots.remove();
  }, []);
  return (
    <div className="py-24 text-center">
      <p className="eyebrow">404 / A SMALL DETOUR</p>
      <h1 className="mt-3 text-display font-semibold">This page doesn’t exist.</h1>
      <Link className="btn mt-7" to="/">
        Back to learning
      </Link>
    </div>
  );
}
