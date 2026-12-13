"use client";

import { useEffect, useState } from "react";
import { InternalLink as Link } from "@/components/internal-link";
import { trackClientEvent } from "@/lib/analytics-client";
import {
  CREATE_RECENT_COPY_PLACEMENT,
  formatCreatedEventDate,
  readCreatedEvents,
  recentCopyEntries,
  recentCopyHref,
  resolveRecentCopyEvents,
  type CreatedEventRecord,
} from "@/lib/created-events";
import { parseCreatePrefill } from "@/lib/create-prefill";
import { useI18n } from "@/lib/i18n/provider";
import {
  RECREATE_HINT_CHANGE_EVENT,
  readDismissedRecreateId,
  recreateHintEvent,
} from "@/lib/recreate-hint";

/**
 * Quiet list of events this device created, shown above the create form.
 *
 * {@link CreateEventForm} renders this on a blank `/create` visit. Nothing
 * is rendered when the device has no history, when `?from=` is already
 * copying an event, or when a saved event was deleted or could not be
 * loaded. A tap opens the same `?from=` prefill as {@link organizerCopyHref}.
 * The click is `cta_click` with placement {@link CREATE_RECENT_COPY_PLACEMENT}.
 *
 * @param search - Create-page query without `?`. `from` hides the list.
 * @param events - Rows to show. Tests pass these. The page omits them and reads this device.
 * @param timeZone - Zone for the created-day label. Tests pass one. The page uses the device zone.
 * @param excludeId - Event the hour-old notice already names. The device path computes this itself.
 * @example
 * ```tsx
 * <CreateRecentCopy search="" />
 * ```
 */
export function CreateRecentCopy({
  search,
  events,
  timeZone,
  excludeId,
}: {
  search: string;
  events?: readonly CreatedEventRecord[];
  timeZone?: string;
  excludeId?: string | null;
}) {
  if (events !== undefined) {
    return (
      <CreateRecentCopyList
        search={search}
        events={events}
        timeZone={timeZone}
        excludeId={excludeId ?? null}
      />
    );
  }
  return <CreateRecentCopyFromDevice search={search} timeZone={timeZone} />;
}

function CreateRecentCopyFromDevice({
  search,
  timeZone,
}: {
  search: string;
  timeZone?: string;
}) {
  const { locale } = useI18n();
  const from = parseCreatePrefill(search).from;
  const [visible, setVisible] = useState<readonly CreatedEventRecord[] | null>(null);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    const onChange = () => setRevision((value) => value + 1);
    window.addEventListener(RECREATE_HINT_CHANGE_EVENT, onChange);
    return () => window.removeEventListener(RECREATE_HINT_CHANGE_EVENT, onChange);
  }, []);

  useEffect(() => {
    // The form is already filled from `?from=`. Do not fetch the history.
    if (from) return;
    const records = readCreatedEvents();
    if (records.length === 0) return;

    let active = true;
    const controller = new AbortController();
    const hinted = recreateHintEvent(records, new Date(), readDismissedRecreateId());
    void resolveRecentCopyEvents(records, {
      locale,
      signal: controller.signal,
      excludeId: hinted?.id ?? null,
    })
      .then((events) => {
        if (active) setVisible(events);
      })
      .catch(() => {
        // A failed read stays hidden. The blank form is unchanged.
        if (active) setVisible([]);
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [from, locale, revision]);

  if (from || !visible || visible.length === 0) return null;
  return (
    <CreateRecentCopyList search={search} events={visible} timeZone={timeZone} excludeId={null} />
  );
}

function CreateRecentCopyList({
  search,
  events,
  timeZone,
  excludeId,
}: {
  search: string;
  events: readonly CreatedEventRecord[];
  timeZone?: string;
  excludeId: string | null;
}) {
  const { t, locale } = useI18n();
  const from = parseCreatePrefill(search).from;
  const shown = recentCopyEntries({
    from,
    records: events,
    availableIds: new Set(events.map((event) => event.id)),
    excludeId,
  });
  const rows = shown.flatMap((event) => {
    const href = recentCopyHref(locale, event.id);
    if (!href) return [];
    return [{ event, href, dateLabel: formatCreatedEventDate(event.createdAt, locale, timeZone) }];
  });
  if (rows.length === 0) return null;

  return (
    <section
      data-create-recent-copy=""
      aria-labelledby="create-recent-copy-heading"
      className="mb-4 rounded-2xl border border-slate-200 bg-white px-3 py-2.5 sm:px-4 sm:py-3 dark:border-slate-800 dark:bg-slate-950"
    >
      <h2
        id="create-recent-copy-heading"
        className="text-xs font-medium text-slate-500 sm:text-sm dark:text-slate-400"
      >
        {t.growth.recentCopy}
      </h2>
      <ul className="mt-1">
        {rows.map(({ event, href, dateLabel }) => (
          <li key={event.id}>
            <Link
              href={href}
              data-cta-placement={CREATE_RECENT_COPY_PLACEMENT}
              data-recent-event-id={event.id}
              onClick={() => {
                trackClientEvent("cta_click", {
                  placement: CREATE_RECENT_COPY_PLACEMENT,
                });
              }}
              className="flex min-h-11 touch-manipulation items-center justify-between gap-3 rounded-lg py-1.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2"
            >
              <span className="min-w-0 flex-1 truncate text-sm font-medium text-slate-800 dark:text-slate-100">
                {event.title}
              </span>
              {dateLabel ? (
                <time
                  dateTime={event.createdAt}
                  className="shrink-0 text-xs text-slate-500 dark:text-slate-400"
                >
                  {dateLabel}
                </time>
              ) : null}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
