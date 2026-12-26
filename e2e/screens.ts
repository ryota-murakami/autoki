/**
 * Diary URLs this suite opens.
 *
 * Other files under `content/blog` are the same article template with
 * different words. They are not extra cases. The slugs are the first posts,
 * so a newer diary file does not rename the test.
 */
export const BLOG_INDEX_JA = "/blog";
export const BLOG_INDEX_EN = "/en/blog";
export const BLOG_POST_JA = "/blog/2026-10-22-hello";
export const BLOG_POST_EN = "/en/blog/2026-10-22-hello";

export const BLOG_SCREEN_PATHS = [
  BLOG_INDEX_JA,
  BLOG_INDEX_EN,
  BLOG_POST_JA,
  BLOG_POST_EN,
] as const;

/**
 * One URL per guide template.
 *
 * City pairs, use-case articles, and comparisons repeat one screen. The
 * index plus a single example is the case. Japanese time-difference pairs
 * already open `/jisa/tokyo-seoul` from the meeting-planner spec.
 */
export const GUIDE_SCREEN_PATHS = [
  "/jisa",
  "/en/time-difference",
  "/en/time-difference/tokyo-seoul",
  "/en/meeting-planner",
  "/tsukaikata",
  "/tsukaikata/meeting",
  "/en/use-cases",
  "/ko/use-cases",
  "/hikaku",
  "/hikaku/chouseisan",
  "/en/alternatives",
  "/ko/alternatives",
  "/ko/alternatives/when2meet",
] as const;

/**
 * Resting pages for the visual sweep.
 *
 * Create, the meeting calculator, and the answered demo already have their
 * own shots in `states.spec.ts`. This list does not take those again.
 */
export const VISUAL_PAGE_PATHS = [
  "/",
  "/en",
  "/ko",
  "/demo",
  "/en/demo",
  "/ko/demo",
  "/jisa/tokyo-seoul",
  ...GUIDE_SCREEN_PATHS,
  ...BLOG_SCREEN_PATHS,
] as const;
