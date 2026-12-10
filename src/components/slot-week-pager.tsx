import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { formatLocalizedDateShort } from "@/lib/dates";
import { formatMessage, type Locale } from "@/lib/i18n/messages";
import type { SlotWeekPage } from "@/lib/slot-weeks";

type WeekPagerLabels = {
  prev: string;
  next: string;
  jump: string;
  /** `{current}` and `{total}`. */
  position: string;
  hint: string;
};

/**
 * Previous / next week and a date jump for a long slot grid.
 *
 * The answer form and the results page render this only when
 * {@link visibleWeekSlots} has an active page. A short event does not mount it.
 *
 * @param pages - Monday weeks that contain slots.
 * @param activeId - Monday id of the week on screen.
 * @param locale - Date headings follow this UI language.
 * @param labels - ja / en / ko copy from `t.weeks`.
 * @param onSelect - Called with the Monday id to show.
 * @example
 * ```tsx
 * <SlotWeekPager pages={pages} activeId={page.id} locale="ja" labels={labels} onSelect={setWeekId} />
 * ```
 */
export function SlotWeekPager({
  pages,
  activeId,
  locale,
  labels,
  onSelect,
}: {
  pages: readonly SlotWeekPage[];
  activeId: string;
  locale: Locale;
  labels: WeekPagerLabels;
  onSelect: (weekId: string) => void;
}): ReactNode {
  if (pages.length === 0) return null;
  const found = pages.findIndex((page) => page.id === activeId);
  // An id from the previous timezone falls back to the first week.
  const index = found === -1 ? 0 : found;
  const active = pages[index];
  const previous = pages[index - 1];
  const next = pages[index + 1];

  return (
    <div
      data-slot-week-pager=""
      data-week-page={active.id}
      className="sticky top-14 z-20 mb-2 scroll-mt-16 rounded-xl border border-slate-200 bg-white/95 px-2 py-1.5 shadow-sm backdrop-blur sm:top-16 dark:border-slate-800 dark:bg-slate-950/95"
    >
      {/* One line. A second row used to push the first clock under the submit bar on a 390×844 phone. */}
      <p className="mb-1 truncate text-xs text-slate-600 dark:text-slate-300">{labels.hint}</p>
      <div className="flex items-center gap-1.5">
        <div className="flex shrink-0 items-center gap-1.5">
          <Button
            type="button"
            variant="outline"
            size="sm"
            data-week-prev=""
            disabled={!previous}
            onClick={() => {
              if (previous) onSelect(previous.id);
            }}
          >
            {labels.prev}
          </Button>
          <p
            data-week-position=""
            aria-live="polite"
            className="min-w-[4.5rem] text-center text-sm font-semibold text-slate-800 dark:text-slate-100"
          >
            {formatMessage(labels.position, { current: index + 1, total: pages.length })}
          </p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            data-week-next=""
            disabled={!next}
            onClick={() => {
              if (next) onSelect(next.id);
            }}
          >
            {labels.next}
          </Button>
        </div>
        <label className="min-w-0 flex-1">
          <span className="sr-only">{labels.jump}</span>
          <select
            data-week-jump=""
            aria-label={labels.jump}
            value={active.id}
            onChange={(event) => {
              const id = event.target.value;
              // Ignore a value that is not one of the built weeks.
              if (pages.some((page) => page.id === id)) onSelect(id);
            }}
            className="h-9 w-full min-w-0 rounded-lg border border-slate-200 bg-white px-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          >
            {pages.map((page) => (
              <option key={page.id} value={page.id}>
                {weekOptionLabel(page, locale)}
              </option>
            ))}
          </select>
        </label>
      </div>
    </div>
  );
}

/**
 * Select label for one week. A single day does not repeat itself.
 *
 * @param page - Week whose slots are on screen.
 * @param locale - UI language for the short date.
 * @returns `12/11 (金) – 12/13 (日)`, or one date when the page is one day.
 */
function weekOptionLabel(page: SlotWeekPage, locale: Locale): string {
  const start = formatLocalizedDateShort(page.start, locale);
  if (page.start === page.end) return start;
  return `${start} – ${formatLocalizedDateShort(page.end, locale)}`;
}
