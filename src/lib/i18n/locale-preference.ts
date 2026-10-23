/**
 * Whether the browser's preferred language is not Japanese.
 *
 * The English-version banner calls this with `navigator.languages`.
 * Only the first entry matters: `ja-JP,en` stays on the Japanese page,
 * and `en-US,ja` sees the hint. An empty list does not guess.
 *
 * @param languages - `navigator.languages`, most preferred first.
 * @returns True when a primary language exists and its subtag is not `ja`.
 * @example
 * ```ts
 * browserPrefersNonJapanese(["en-US", "en"]);
 * ```
 */
export function browserPrefersNonJapanese(languages: readonly string[]): boolean {
  const primary = languages.find((language) => language.trim());
  if (!primary) return false;
  // `ja-JP` and the legacy `ja_JP` form both count as Japanese.
  const subtag = primary.trim().toLowerCase().split(/[-_]/)[0];
  return subtag !== "ja";
}
