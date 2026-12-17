"use client";

import { useEffect, useState } from "react";

type ClockCity = {
  timeZone: string;
  nameJa: string;
  nameEn: string;
};

/**
 * Live clocks for the two cities on a time-difference page.
 *
 * Mounted from each locale panel. The first paint is a placeholder so the
 * static HTML does not bake a stale second; the interval then shows the
 * browser's current time and the live UTC gap.
 *
 * @param cityA - Left city (the pair's origin).
 * @param cityB - Right city.
 * @param locale - Copy language for this panel, independent of the toggle.
 * @example
 * ```tsx
 * <TimeDiffClocks cityA={pair.a} cityB={pair.b} locale="ja" />
 * ```
 */
export function TimeDiffClocks({
  cityA,
  cityB,
  locale,
}: {
  cityA: ClockCity;
  cityB: ClockCity;
  locale: "ja" | "en";
}) {
  const [now, setNow] = useState<Date | null>(null);

  useEffect(() => {
    const tick = () => setNow(new Date());
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, []);

  const nameA = locale === "en" ? cityA.nameEn : cityA.nameJa;
  const nameB = locale === "en" ? cityB.nameEn : cityB.nameJa;
  const diff = now ? offsetMinutes(cityB.timeZone, now) - offsetMinutes(cityA.timeZone, now) : null;

  return (
    <div className="grid gap-3 sm:grid-cols-2" data-testid="live-clocks">
      <ClockCard name={nameA} timeZone={cityA.timeZone} now={now} locale={locale} />
      <ClockCard name={nameB} timeZone={cityB.timeZone} now={now} locale={locale} />
      <p className="sm:col-span-2 text-sm font-medium text-emerald-800 dark:text-emerald-200">
        {locale === "en" ? "Difference right now: " : "いまの時差: "}
        {diff === null ? "—" : liveDiffLabel(diff, nameA, nameB, locale)}
      </p>
    </div>
  );
}

function ClockCard({
  name,
  timeZone,
  now,
  locale,
}: {
  name: string;
  timeZone: string;
  now: Date | null;
  locale: "ja" | "en";
}) {
  const formatted = now
    ? new Intl.DateTimeFormat(locale === "ja" ? "ja-JP" : "en-GB", {
        timeZone,
        weekday: "short",
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hourCycle: "h23",
      }).format(now)
    : "—";
  const offset = now ? formatOffset(offsetMinutes(timeZone, now)) : "";

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-950">
      <p className="text-sm text-slate-500 dark:text-slate-400">{name}</p>
      <p className="mt-1 font-mono text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
        {formatted}
      </p>
      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{offset}</p>
    </div>
  );
}

function offsetMinutes(timeZone: string, date: Date): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    timeZoneName: "shortOffset",
    hour: "2-digit",
  }).formatToParts(date);
  const name = parts.find((part) => part.type === "timeZoneName")?.value ?? "GMT";
  if (name === "GMT" || name === "UTC") return 0;
  const match = /(?:GMT|UTC)([+-])(\d{1,2})(?::(\d{2}))?/.exec(name);
  if (!match) return 0;
  const sign = match[1] === "+" ? 1 : -1;
  return sign * (Number(match[2]) * 60 + Number(match[3] ?? 0));
}

function formatOffset(minutes: number): string {
  const sign = minutes < 0 ? "−" : "+";
  const abs = Math.abs(minutes);
  const hours = Math.floor(abs / 60);
  const mins = abs % 60;
  if (mins === 0) return `UTC${sign}${hours}`;
  return `UTC${sign}${hours}:${String(mins).padStart(2, "0")}`;
}

function liveDiffLabel(
  diffMinutes: number,
  nameA: string,
  nameB: string,
  locale: "ja" | "en",
): string {
  const abs = Math.abs(diffMinutes);
  const hours = Math.floor(abs / 60);
  const minutes = abs % 60;
  if (diffMinutes === 0) {
    return locale === "ja" ? `${nameA}と${nameB}は同じ時刻` : `${nameA} and ${nameB} match`;
  }
  const duration =
    locale === "ja"
      ? minutes === 0
        ? `${hours}時間`
        : hours === 0
          ? `${minutes}分`
          : `${hours}時間${minutes}分`
      : minutes === 0
        ? `${hours} hour${hours === 1 ? "" : "s"}`
        : `${hours}h ${minutes}m`;
  if (locale === "ja") {
    return diffMinutes < 0 ? `${nameB}が${duration}遅れ` : `${nameB}が${duration}進み`;
  }
  return diffMinutes < 0 ? `${nameB} is ${duration} behind ${nameA}` : `${nameB} is ${duration} ahead of ${nameA}`;
}
