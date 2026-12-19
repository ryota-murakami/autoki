"use client";

import { useEffect, useMemo, useState } from "react";
import { InternalLink as Link } from "@/components/internal-link";
import { useRouter } from "next/navigation";
import { Check, Copy } from "lucide-react";
import { trackClientEvent } from "@/lib/analytics-client";
import { DateField } from "@/components/date-picker";
import { Button } from "@/components/ui/button";
import type { Locale } from "@/lib/i18n/messages";
import { carryInternalFlag, meetingPlannerPath } from "@/lib/i18n/paths";
import { todayInTimeZone } from "@/lib/meeting-planner/time";
import { dayOffsetLabel } from "@/lib/time-diff/copy";
import { formatUtcOffset } from "@/lib/time-diff/compute";
import { labelForZone } from "@/lib/time-diff/cities";
import { buildMeetingGrid } from "@/lib/meeting-planner/grid";
import {
  dayLengthNote,
  dstNoticeText,
  overlapLine,
  plannerCopy,
} from "@/lib/meeting-planner/copy";
import {
  addZone,
  MAX_CITIES,
  MIN_CITIES,
  plannerCreateHref,
  plannerHref,
  plannerShareUrl,
  removeZone,
  replaceZone,
  zoneChoices,
  type PlannerState,
} from "@/lib/meeting-planner/query";

/**
 * Interactive date and city controls plus the aligned hour grid.
 *
 * {@link MeetingPlannerPage} renders this inside the article. The first
 * paint uses the server-parsed URL state, then a replace writes `date` and
 * `tz` when they were missing so the address bar matches the grid.
 *
 * @param locale - Copy and default-city language.
 * @param initial - State already parsed from the request.
 * @example
 * ```tsx
 * <MeetingPlannerTool locale="ja" initial={state} />
 * ```
 */
export function MeetingPlannerTool({
  locale,
  initial,
  internal = null,
}: {
  locale: Locale;
  initial: PlannerState;
  /** `1` or `0` from the request, so the create link keeps `?internal=`. */
  internal?: string | null;
}) {
  const router = useRouter();
  const copy = plannerCopy(locale);
  const path = meetingPlannerPath(locale);
  const serverKey = `${initial.date}|${initial.timeZones.join(",")}`;
  const [prevKey, setPrevKey] = useState(serverKey);
  const [state, setState] = useState(initial);
  const [copied, setCopied] = useState(false);
  // The server state changed (back button, shared navigation). Reset local edits.
  if (serverKey !== prevKey) {
    setPrevKey(serverKey);
    setState(initial);
  }

  const grid = useMemo(() => buildMeetingGrid(state), [state]);
  const choices = useMemo(() => zoneChoices(locale), [locale]);
  const lengthNote = dayLengthNote(grid, locale);

  useEffect(() => {
    const current = new URLSearchParams(window.location.search);
    if (current.get("date") === initial.date && current.get("tz") === initial.timeZones.join(",")) {
      return;
    }
    router.replace(plannerHref(path, initial, current), { scroll: false });
  }, [initial, path, router]);

  const commit = (next: PlannerState) => {
    setState(next);
    const current = new URLSearchParams(window.location.search);
    router.replace(plannerHref(path, next, current), { scroll: false });
  };

  return (
    <div className="mt-6">
      <div className="rounded-2xl border border-slate-200 p-4 dark:border-slate-800">
        <label className="block text-sm font-medium text-slate-700 dark:text-slate-200" htmlFor="planner-date">
          {copy.dateLabel}
        </label>
        <DateField
          id="planner-date"
          className="mt-1"
          value={state.date}
          today={todayInTimeZone(state.timeZones[0] ?? "Asia/Tokyo")}
          onChange={(date) => commit({ ...state, date })}
        />
        <p className="mt-2 text-xs leading-5 text-slate-500 dark:text-slate-400">{copy.referenceHint}</p>
        <ul className="mt-4 space-y-3">
          {state.timeZones.map((zone, index) => (
            <li key={index} className="flex items-end gap-2">
              <label className="block min-w-0 flex-1 text-sm font-medium text-slate-700 dark:text-slate-200">
                {copy.cityLegend} {index + 1}
                <select
                  value={zone}
                  aria-label={`${copy.cityLegend} ${index + 1}`}
                  onChange={(event) =>
                    commit({
                      ...state,
                      timeZones: replaceZone(state.timeZones, index, event.target.value),
                    })
                  }
                  className="mt-1 flex h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-base sm:text-sm dark:border-slate-700 dark:bg-slate-950"
                >
                  {optionsFor(choices, zone).map((choice) => (
                    <option key={choice.timeZone} value={choice.timeZone}>
                      {choice.label}
                    </option>
                  ))}
                </select>
              </label>
              <button
                type="button"
                className="inline-flex h-11 min-h-11 min-w-11 shrink-0 touch-manipulation items-center justify-center rounded-xl px-3 text-sm text-slate-500 dark:text-slate-400 hover:bg-slate-100 hover:text-slate-800 disabled:opacity-40 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                disabled={state.timeZones.length <= MIN_CITIES}
                onClick={() => commit({ ...state, timeZones: removeZone(state.timeZones, index) })}
              >
                {copy.removeCity}
              </button>
            </li>
          ))}
        </ul>
        <button
          type="button"
          className="mt-3 text-sm font-medium text-emerald-700 hover:underline disabled:opacity-40 dark:text-emerald-300"
          disabled={state.timeZones.length >= MAX_CITIES}
          onClick={() => commit({ ...state, timeZones: addZone(state.timeZones) })}
        >
          {copy.addCity}
        </button>
      </div>

      {grid.notices.length > 0 ? (
        <ul className="mt-4 space-y-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-950 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-100">
          {grid.notices.map((notice) => (
            <li key={`${notice.timeZone}-${notice.at.toISOString()}`}>
              {dstNoticeText(notice.timeZone, notice, locale)}
            </li>
          ))}
        </ul>
      ) : null}

      <section className="mt-6" aria-label={copy.overlapTitle}>
        <h2 className="text-xl font-semibold text-slate-900 dark:text-white">{copy.overlapTitle}</h2>
        {grid.overlaps.length === 0 ? (
          <p className="mt-3 leading-7 text-slate-700 dark:text-slate-300">{copy.noOverlap}</p>
        ) : (
          <ul className="mt-3 space-y-2 leading-7 text-slate-800 dark:text-slate-200">
            {grid.overlaps.map((span) => (
              <li key={span.start.toISOString()}>{overlapLine(span, locale)}</li>
            ))}
          </ul>
        )}
      </section>

      <div className="mt-4 max-w-full overflow-x-auto overscroll-x-contain rounded-2xl border border-slate-200 dark:border-slate-800">
        <table className="w-max border-collapse text-xs">
          <caption className="px-3 py-2 text-left text-xs leading-5 text-slate-500 dark:text-slate-400">
            {copy.scrollHint}
            {lengthNote ? ` ${lengthNote}` : ""}
          </caption>
          <tbody>
            {state.timeZones.map((zone, cityIndex) => (
              <tr key={zone} className="border-t border-slate-100 first:border-t-0 dark:border-slate-800">
                <th
                  scope="row"
                  className="sticky left-0 z-10 min-w-[5.5rem] border-r border-slate-200 bg-white px-2 py-2 text-left font-medium text-slate-800 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                >
                  {labelForZone(zone, locale)}
                </th>
                {grid.slots.map((slot, slotIndex) => {
                  const city = slot.cities[cityIndex];
                  if (!city) return null;
                  const tone = slot.overlap
                    ? "bg-emerald-300 font-semibold text-emerald-950 dark:bg-emerald-700 dark:text-white"
                    : city.working
                      ? "bg-emerald-50 text-slate-800 dark:bg-emerald-950/40 dark:text-emerald-100"
                      : "text-slate-400";
                  const repeated = clockRepeats(grid.slots, slotIndex, cityIndex);
                  return (
                    <td
                      key={slot.instant.toISOString()}
                      className={`whitespace-nowrap px-1.5 py-2 text-center font-mono ${tone}`}
                    >
                      {dayOffsetLabel(city.dayOffset, locale)}
                      {city.clock}
                      {repeated ? (
                        <span className="block text-[10px] font-sans font-normal">
                          {formatUtcOffset(city.offsetMinutes)}
                        </span>
                      ) : null}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className="mt-3 flex flex-wrap gap-4 text-xs text-slate-500 dark:text-slate-400">
        <li className="flex items-center gap-2">
          <span
            className="inline-block h-3 w-3 rounded-sm bg-emerald-300 dark:bg-emerald-700"
            aria-hidden
          />
          {copy.legendOverlap}
        </li>
        <li className="flex items-center gap-2">
          <span
            className="inline-block h-3 w-3 rounded-sm bg-emerald-100 dark:border dark:border-emerald-800 dark:bg-emerald-950/40"
            aria-hidden
          />
          {copy.legendWorking}
        </li>
      </ul>

      <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
        <Button
          type="button"
          variant="outline"
          className="w-full sm:w-auto"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(
                plannerShareUrl(window.location.origin, locale, state),
              );
              setCopied(true);
              window.setTimeout(() => setCopied(false), 2000);
            } catch {
              setCopied(false);
            }
          }}
        >
          {copied ? <Check className="h-4 w-4" aria-hidden /> : <Copy className="h-4 w-4" aria-hidden />}
          {copied ? copy.shared : copy.share}
        </Button>
        <Link
          href={carryInternalFlag(
            plannerCreateHref(locale, state.timeZones),
            new URLSearchParams(internal ? `internal=${internal}` : ""),
          )}
          className="w-full sm:w-auto"
          onClick={() => {
            trackClientEvent("cta_click", { placement: "planner_cta" });
          }}
        >
          <Button size="lg" className="w-full sm:w-auto">
            {copy.cta}
          </Button>
        </Link>
      </div>
    </div>
  );
}

function optionsFor(
  choices: Array<{ timeZone: string; label: string }>,
  current: string,
): Array<{ timeZone: string; label: string }> {
  if (choices.some((choice) => choice.timeZone === current)) return choices;
  return [{ timeZone: current, label: current }, ...choices];
}

function clockRepeats(
  slots: Array<{ cities: Array<{ clock: string }> }>,
  slotIndex: number,
  cityIndex: number,
): boolean {
  const clock = slots[slotIndex]?.cities[cityIndex]?.clock;
  if (!clock) return false;
  const previous = slots[slotIndex - 1]?.cities[cityIndex]?.clock;
  const next = slots[slotIndex + 1]?.cities[cityIndex]?.clock;
  return clock === previous || clock === next;
}
