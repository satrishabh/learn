// Build-time site settings from Vite's environment. Only the app shell imports this: the modules the learning
// tests compile as CommonJS must not, because import.meta does not exist there.

/** True for the GitHub Pages build (VITE_STATIC_SITE=true): content from data/*.json, learner data in this browser. */
export const STATIC_SITE = import.meta.env.VITE_STATIC_SITE === "true";

/** Where the app is served from, always ending in "/": "/" on a custom domain, "/learn/" on <owner>.github.io/learn. */
export const BASE_PATH = import.meta.env.BASE_URL;

/** The public address used for canonical and share URLs. */
export const SITE_URL = ((import.meta.env.VITE_SITE_URL as string | undefined) || "https://learn.sarvaikam.com").replace(/\/$/, "");

/**
 * The Sarvaikam app that hosts the Claude assistant, from VITE_ASSISTANT_URL (the ASSISTANT_URL repository variable in
 * the Pages build). Empty, the default: lessons show no "Ask Claude" link. Lessons link to <app>/assistant?lesson=...,
 * which reads the lesson's public JSON from this site; this site never calls the app.
 */
export const ASSISTANT_URL = ((import.meta.env.VITE_ASSISTANT_URL as string | undefined) || "").replace(/\/$/, "");
