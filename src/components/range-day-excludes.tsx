import type { ReactNode } from "react";
import { formatLocalizedDate, formatLocalizedDateShort } from "@/lib/dates";
import { formatMessage, type Locale } from "@/lib/i18n/messages";
import { daysInsideRange, listRangeDays } from "@/lib/range-excludes";

type RangeDayExcludeLabels = {
  group: string;
  hint: string;
  /** `{kept}` and `{total}`. */
  count: string;
  /** `{day}` is the long date. */
  exclude: string;
  /** `{day}` is the long date. */
  restore: string;
};

/**
 * Days inside a range the organizer can leave out or put back.
 *
 * The create form and the edit form render this under the range fields.
 * Every day starts included. Tapping one leaves it out of the candidates.
 *
 * @param start - Range start, `yyyy-MM-dd`.
 * @param end - Range end, `yyyy-MM-dd`.
 * @param excluded - Days already left out. Days outside the range are ignored.
 * @param locale - Chip text and button names follow this UI language.
 * @param labels - ja / en / ko copy from `t.create.form`.
 * @param onToggle - Called with the day to leave out or put back.
 * @returns Nothing when the range has no days.
 * @example
 * ```tsx
 * <RangeDayExcludes
 *   start="2026-01-15"
 *   end="2026-01-19"
 *   excluded={["2026-01-17"]}
 *   locale="ja"
 *   labels={labels}
 *   onToggle={toggle}
 * />
 * ```
 */
export function RangeDayExcludes({
  start,
  end,
  excluded,
  locale,
  labels,
  onToggle,
}: {
  start: string;
  end: string;
  excluded: readonly string[];
  locale: Locale;
  labels: RangeDayExcludeLabels;
  onToggle: (day: string) => void;
}): ReactNode {
  const days = listRangeDays(start, end);
  if (days.length === 0) return null;

  const leftOut = new Set(daysInsideRange(excluded, start, end));
  const kept = days.length - leftOut.size;

  return (
    <div role="group" aria-label={labels.group} className="space-y-2">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <p className="text-sm font-medium text-slate-800 dark:text-slate-100">{labels.group}</p>
        <p data-range-day-count="" className="text-sm font-medium text-slate-800 dark:text-slate-100">
          {formatMessage(labels.count, { kept, total: days.length })}
        </p>
      </div>
      <p className="text-xs leading-5 text-slate-500 dark:text-slate-400">{labels.hint}</p>
      <div className="flex max-h-40 flex-wrap gap-1.5 overflow-y-auto">
        {days.map((day) => {
          const isExcluded = leftOut.has(day);
          const long = formatLocalizedDate(day, locale);
          return (
            <button
              key={day}
              type="button"
              data-range-day={day}
              data-range-excluded={isExcluded ? "true" : "false"}
              aria-pressed={!isExcluded}
              aria-label={formatMessage(isExcluded ? labels.restore : labels.exclude, { day: long })}
              onClick={() => onToggle(day)}
              className={
                isExcluded
                  ? "rounded-full border border-dashed border-slate-300 bg-slate-50 px-2.5 py-1 text-xs text-slate-400 line-through dark:border-slate-700 dark:bg-slate-900 dark:text-slate-500"
                  : "rounded-full border border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:hover:bg-slate-900"
              }
            >
              {formatLocalizedDateShort(day, locale)}
            </button>
          );
        })}
      </div>
    </div>
  );
}
