/**
 * What Playwright E2E coverage is allowed to count.
 *
 * The percentage is application behavior. Diary content is specified as out
 * of scope here and in `AGENTS.md`. This list is not a way to hide a missed
 * branch in the app. Do not add `v8 ignore` inside `src/` to raise the number.
 *
 * Out of scope:
 * - `content/blog/**\/*.md` and `*.mdx`. One file is one post. The frontmatter
 *   (`title`, `date`, `description`, `tags`, `lang`) and the markdown body
 *   are per-article data. A new post must not become a coverage file, a
 *   required test, or a required screenshot.
 * - A source map path that points at those files. The bytes belong to the
 *   article, not to the renderer.
 *
 * Still in scope: `src/lib/blog` (the markdown parser, the loader, the feed,
 * metadata, and the share labels), `src/components/blog` (the index, the
 * article chrome, and the prose renderer), and the blog routes under
 * `src/app`. The suite opens `/blog`, `/en/blog`, `/blog/2026-10-22-hello`,
 * and `/en/blog/2026-10-22-hello`. It does not open the other posts.
 *
 * Also out of scope:
 * - Next's generated route entries (`opengraph-image.png.mjs`,
 *   `*--route-entry.js`, `*--metadata.js`, font chunks). They are build
 *   output. The `.tsx` files that define icons, the manifest, robots, and
 *   the sitemap stay in the total.
 * - Files with no runtime: `*.d.ts`, and modules that only export types
 *   (`src/lib/alternatives/types.ts`, `src/lib/occasions/types.ts`).
 * - `src/lib/indexnow.ts` and `scripts/indexnow.ts`. IndexNow is a manual
 *   CLI. The E2E server never calls it. `src/app/fonts.ts` is the font
 *   module Next inlines at build; it has no request path.
 *
 * Still counted, and not finished by a browser visit: a throwing
 * `localStorage`, a stored history over the size cap, an aborted recent-copy
 * fetch, www-redirect hosts other than the one `www.autoki.app` request,
 * bot user agents beyond the one Googlebot post, the create idempotency
 * replay (the form swallows the second click), copy for guide slugs the
 * suite does not open, and confirm or edit branches that need the API to
 * throw. `AGENTS.md` lists those. Do not exclude them here to raise the number.
 *
 * @param sourcePath - Repo-relative path, or a source-map URL that contains one.
 * @returns Whether the path is diary content.
 */
export function isDiaryContentPath(sourcePath) {
  const value = String(sourcePath).replaceAll("\\", "/");
  return value.includes("/content/blog/") || value.startsWith("content/blog/");
}

/**
 * Keep a source file in the E2E total.
 *
 * {@link isDiaryContentPath} runs first. Tests, declaration files, and
 * anything outside `src/app`, `src/components`, and `src/lib` stay out too.
 *
 * @param sourcePath - Path after normalization, repo-relative.
 * @returns Whether the file is application code.
 */
export function isAppCoverageFile(sourcePath) {
  if (isDiaryContentPath(sourcePath)) return false;
  if (
    !sourcePath.startsWith("src/app/") &&
    !sourcePath.startsWith("src/components/") &&
    !sourcePath.startsWith("src/lib/")
  ) {
    return false;
  }
  if (sourcePath.includes(".test.") || sourcePath.includes(".spec.")) return false;
  if (sourcePath.endsWith(".d.ts")) return false;
  // Application source is TypeScript. Next emits `.js` / `.mjs` route entries
  // next to those files during `next build`; they are not a second copy of the app.
  if (!sourcePath.endsWith(".ts") && !sourcePath.endsWith(".tsx")) return false;
  if (sourcePath === "src/lib/indexnow.ts") return false;
  if (sourcePath === "src/lib/alternatives/types.ts") return false;
  if (sourcePath === "src/lib/occasions/types.ts") return false;
  if (sourcePath === "src/app/fonts.ts") return false;
  return true;
}
