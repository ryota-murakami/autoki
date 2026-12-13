import { unstable_cache } from "next/cache";
import type { ReactNode } from "react";
import { ensureDb } from "@/lib/db";
import { formatMessage, getMessages, type Locale } from "@/lib/i18n/messages";

/**
 * How long a successful tally stays in the Next.js data cache.
 *
 * Home, create, and answer pages all call {@link getPublicUsageCounts}.
 * Ten minutes keeps Turso off the hot path of `/e/[id]` and still lets the
 * printed number move with new rows. A failed read is not cached: the next
 * render tries again.
 */
export const PUBLIC_USAGE_REVALIDATE_SECONDS = 10 * 60;

/** `Intl` locale for the grouping separators on each page language. */
const USAGE_NUMBER_LOCALE: Record<Locale, string> = {
  ja: "ja-JP",
  en: "en-US",
  ko: "ko-KR",
};

export type PublicUsageCounts = {
  events: number;
  answers: number;
};

export type UsageKind = "events" | "answers";

/**
 * Real events and answers, with review rows removed.
 *
 * Title match is the case-insensitive substring `test`, which also covers
 * `[test]` and words such as `latest`, plus `テスト`. An event created as internal traffic (cookie, header, or a
 * loopback referrer on `create_event`) is removed even when the title is
 * ordinary. Answers belong to those events, so they leave with them.
 * Counts are exact. The sentence prints that number.
 *
 * @returns Row totals after the exclusions. Throws when the database read fails.
 */
export async function readPublicUsageCounts(): Promise<PublicUsageCounts> {
  const db = await ensureDb();
  // `NOT IN` is unknown for every row if the subquery can yield NULL.
  // The title id is never null, and `json_extract` nulls are filtered out.
  const result = await db.$client.execute(`
    WITH excluded AS (
      SELECT id FROM events
      WHERE instr(lower(title), 'test') > 0
         OR instr(title, 'テスト') > 0
      UNION
      SELECT json_extract(metadata, '$.eventId') AS id
      FROM analytics_events
      WHERE type = 'create_event'
        AND json_extract(metadata, '$.eventId') IS NOT NULL
        AND (
          internal = 1
          OR lower(
            replace(replace(coalesce(referrer_host, ''), '[', ''), ']', '')
          ) IN ('localhost', '127.0.0.1', '::1')
        )
    )
    SELECT
      (SELECT count(*) FROM events WHERE id NOT IN (SELECT id FROM excluded)) AS event_count,
      (SELECT count(*) FROM availabilities WHERE event_id NOT IN (SELECT id FROM excluded)) AS answer_count
  `);
  const row = result.rows[0] as unknown as {
    event_count: number | bigint;
    answer_count: number | bigint;
  };
  return {
    events: Number(row.event_count),
    answers: Number(row.answer_count),
  };
}

const cachedPublicUsage = unstable_cache(readPublicUsageCounts, ["autoki-public-usage"], {
  revalidate: PUBLIC_USAGE_REVALIDATE_SECONDS,
});

/**
 * Whether this process has no Next.js data cache.
 *
 * Vitest calls the pages outside a render, and {@link unstable_cache} then
 * throws. The tally is still read once. A real database error is not this.
 *
 * @param error - Rejection from the cached read.
 * @returns True only for the missing incremental cache.
 */
function isMissingUsageCache(error: unknown): boolean {
  return error instanceof Error && error.message.includes("incrementalCache missing");
}

/**
 * Public totals, reused for about ten minutes inside a Next.js render.
 *
 * Home, create, and the answer page call this. A database failure returns
 * null so the page still renders and simply omits the line.
 *
 * @returns Exact counts, or null when the read failed.
 */
export async function getPublicUsageCounts(): Promise<PublicUsageCounts | null> {
  try {
    return await cachedPublicUsage();
  } catch (error) {
    // Outside a Next render there is no data cache. Read once instead.
    if (!isMissingUsageCache(error)) {
      console.error("public usage counts failed", error);
      return null;
    }
  }
  try {
    return await readPublicUsageCounts();
  } catch (error) {
    console.error("public usage counts failed", error);
    return null;
  }
}

/**
 * The exact total, with the locale's grouping separators.
 *
 * 198 stays `198`. 1234 becomes `1,234` in ja, en, and ko. Zero and a
 * non-finite value stay hidden so the page does not say 「0件」.
 *
 * @param locale - Page language. Picks `ja-JP`, `en-US`, or `ko-KR`.
 * @param count - Exact total from {@link readPublicUsageCounts}.
 * @returns The digits to print, or null when the line should stay hidden.
 * @example
 * ```ts
 * formatUsageCount("ja", 1234);
 * ```
 */
export function formatUsageCount(locale: Locale, count: number): string | null {
  // Zero is not social proof. NaN is not a row count.
  if (!Number.isFinite(count) || count < 1) return null;
  return new Intl.NumberFormat(USAGE_NUMBER_LOCALE[locale], {
    maximumFractionDigits: 0,
  }).format(count);
}

/**
 * One sentence for a locale, quoting the exact total.
 *
 * {@link usageProof} calls this after the cached read. The number is not
 * floored. Grouping separators follow the page language.
 *
 * @param locale - Page language.
 * @param kind - Events on home and create. Answers on home and `/e/[id]`.
 * @param count - Exact total.
 * @returns The sentence, or null when the total is empty or not a number.
 * @example
 * ```ts
 * publicUsageSentence("ja", "events", 198);
 * ```
 */
export function publicUsageSentence(
  locale: Locale,
  kind: UsageKind,
  count: number,
): string | null {
  const shown = formatUsageCount(locale, count);
  if (shown == null) return null;
  const messages = getMessages(locale);
  // Two sentences share one total. The page picks which line to mount.
  const template = kind === "events" ? messages.usage.events : messages.usage.answers;
  return formatMessage(template, { count: shown });
}

/**
 * The compact totals for the home hero, or null when either total is hidden.
 *
 * Home calls this once. Create and the answer page keep {@link usageProof},
 * which is one full sentence. A failed read returns null so the trust line
 * still renders and the page does not break.
 *
 * @param locale - Page language.
 * @returns A span such as ` / これまでに165件・413人が利用`, or null.
 * @example
 * ```ts
 * await homeUsageClause("ja");
 * ```
 */
export async function homeUsageClause(locale: Locale): Promise<ReactNode> {
  const counts = await getPublicUsageCounts();
  if (!counts) return null;
  const events = formatUsageCount(locale, counts.events);
  const answers = formatUsageCount(locale, counts.answers);
  // The combined line needs both totals. One empty side stays off the hero.
  if (!events || !answers) return null;
  const text = formatMessage(getMessages(locale).landing.heroUsage, { events, answers });
  return (
    <span data-usage="home" className="whitespace-nowrap">
      {" / "}
      {text}
    </span>
  );
}

/**
 * The one-line proof, or null when the count is hidden or the read failed.
 *
 * Server pages pass the node into client components. The client renders the
 * node with no extra branch, and a null node adds nothing to the layout.
 *
 * @param locale - Page language.
 * @param kind - Which total this line quotes.
 * @param className - Placement classes for that page.
 * @returns A paragraph, or null.
 */
export async function usageProof(
  locale: Locale,
  kind: UsageKind,
  className: string,
): Promise<ReactNode> {
  const counts = await getPublicUsageCounts();
  if (!counts) return null;
  const count = kind === "events" ? counts.events : counts.answers;
  const text = publicUsageSentence(locale, kind, count);
  if (!text) return null;
  return (
    <p data-usage={kind} className={className}>
      {text}
    </p>
  );
}
