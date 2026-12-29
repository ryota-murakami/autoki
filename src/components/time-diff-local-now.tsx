"use client";

import { formatInTimeZone } from "date-fns-tz";
import { useEffect, useState } from "react";

type LocalNowCity = {
  timeZone: string;
  label: string;
};

const JA_WEEKDAYS = ["月", "火", "水", "木", "金", "土", "日"] as const;
const EN_WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;

/**
 * Current local time, date, and weekday for both cities on a pair page.
 *
 * The article mounts this under the "いまの時差" section. The first paint
 * uses `initialIso` from the server so static HTML already shows a clock
 * and hydration matches. After mount the browser clock replaces that
 * instant every second.
 *
 * @param cityA - Left city label and IANA zone.
 * @param cityB - Right city label and IANA zone.
 * @param locale - Copy language for weekday names.
 * @param initialIso - Page timestamp from {@link timeDiffInstant}.
 * @example
 * ```tsx
 * <TimeDiffLocalNow
 *   cityA={{ timeZone: "Asia/Tokyo", label: "東京" }}
 *   cityB={{ timeZone: "America/Los_Angeles", label: "ロサンゼルス（LA・ロス）" }}
 *   locale="ja"
 *   initialIso="2026-11-29T00:00:00.000Z"
 * />
 * ```
 */
export function TimeDiffLocalNow({
  cityA,
  cityB,
  locale,
  initialIso,
}: {
  cityA: LocalNowCity;
  cityB: LocalNowCity;
  locale: "ja" | "en";
  initialIso: string;
}) {
  const [now, setNow] = useState(() => new Date(initialIso));

  useEffect(() => {
    const tick = () => setNow(new Date());
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, []);

  return (
    <div className="mt-4 grid gap-3 sm:grid-cols-2" data-testid="local-now">
      <LocalNowCard city={cityA} now={now} locale={locale} />
      <LocalNowCard city={cityB} now={now} locale={locale} />
    </div>
  );
}

/**
 * One city's date, weekday, and clock.
 *
 * @param city - Label and IANA zone.
 * @param now - Instant to format.
 * @param locale - Weekday language.
 */
function LocalNowCard({
  city,
  now,
  locale,
}: {
  city: LocalNowCity;
  now: Date;
  locale: "ja" | "en";
}) {
  const parts = localNowParts(now, city.timeZone, locale);
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-950">
      <p className="text-sm text-slate-500 dark:text-slate-400">{city.label}</p>
      <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
        {locale === "ja" ? `${parts.date}（${parts.weekday}）` : `${parts.date} (${parts.weekday})`}
      </p>
      <p className="mt-1 font-mono text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
        {parts.clock}
      </p>
    </div>
  );
}

/**
 * Deterministic wall-clock pieces for one zone.
 *
 * Server HTML and the first client paint share this so hydration does not
 * depend on `Intl` differences between Node and the browser.
 *
 * @param instant - Absolute time.
 * @param timeZone - IANA zone.
 * @param locale - Weekday language.
 * @returns Date, weekday, and `HH:mm`.
 */
function localNowParts(
  instant: Date,
  timeZone: string,
  locale: "ja" | "en",
): { date: string; weekday: string; clock: string } {
  const stamp = formatInTimeZone(instant, timeZone, "yyyy-M-d-H-m-i");
  const [year, month, day, hour, minute, isoDow] = stamp.split("-");
  const weekdayIndex = Number(isoDow) - 1;
  const weekday = locale === "ja" ? JA_WEEKDAYS[weekdayIndex] : EN_WEEKDAYS[weekdayIndex];
  const clock = `${hour.padStart(2, "0")}:${minute.padStart(2, "0")}`;
  // Japanese pages print a Japanese calendar date. English keeps ISO order.
  if (locale === "ja") {
    return { date: `${year}年${month}月${day}日`, weekday, clock };
  }
  return { date: `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`, weekday, clock };
}
