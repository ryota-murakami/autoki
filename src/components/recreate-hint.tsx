"use client";

import { useEffect, useState } from "react";
import { InternalLink } from "@/components/internal-link";
import { Button, buttonVariants } from "@/components/ui/button";
import { trackClientEvent } from "@/lib/analytics-client";
import { readCreatedEvents, type CreatedEventRecord } from "@/lib/created-events";
import { useI18n } from "@/lib/i18n/provider";
import {
  dismissRecreateHint,
  RECREATE_HINT_CHANGE_EVENT,
  readDismissedRecreateId,
  readOrganizerKeys,
  recreateEditHref,
  recreateHintEvent,
} from "@/lib/recreate-hint";

/**
 * Short notice above the create form when this device made an event in the last hour.
 *
 * {@link CreateEventForm} renders this on `/create`. Nothing is rendered for a
 * first visit, for an event older than an hour, while editing, or after the
 * close button. "直す" opens that event's edit page. The shared URL does not
 * change. Tests pass `records`. The page omits them and reads this device.
 *
 * @param records - Device history. Omit to read `localStorage` after mount.
 * @param now - Clock for the hour window. Omit to use the current time.
 * @param organizerKeys - Secrets for the edit link. Omit to read this device.
 * @param dismissedId - Event id already closed. Tests pass one. The page reads sessionStorage.
 * @example
 * ```tsx
 * <RecreateHint />
 * ```
 */
export function RecreateHint({
  records,
  now,
  organizerKeys,
  dismissedId,
}: {
  records?: readonly CreatedEventRecord[];
  now?: Date;
  organizerKeys?: Readonly<Record<string, string>>;
  dismissedId?: string | null;
}) {
  if (records !== undefined) {
    return (
      <RecreateHintList
        records={records}
        now={now ?? new Date()}
        organizerKeys={organizerKeys ?? {}}
        dismissedId={dismissedId ?? null}
      />
    );
  }
  return <RecreateHintFromDevice now={now} />;
}

/**
 * Confirm before creating when the title matches an event from the last hour.
 *
 * {@link CreateEventForm} renders this after a valid submit and before
 * `POST /api/events`. "前のイベントを直す" leaves the shared URL in place.
 * "新しく作る" continues the create. The dialog does not replace that choice.
 *
 * @param title - Title that matched.
 * @param onEdit - Opens the edit page for the earlier event.
 * @param onCreateNew - Continues the create that was already validated.
 * @example
 * ```tsx
 * <RecreateConfirmDialog title="予備審査" onEdit={() => undefined} onCreateNew={() => undefined} />
 * ```
 */
export function RecreateConfirmDialog({
  title,
  onEdit,
  onCreateNew,
}: {
  title: string;
  onEdit: () => void;
  onCreateNew: () => void;
}) {
  const { t, format } = useI18n();
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/40 p-4 sm:items-center">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="recreate-confirm-title"
        data-recreate-confirm=""
        className="w-full max-w-md rounded-2xl border border-emerald-200 bg-white px-4 py-4 shadow-lg dark:border-emerald-900 dark:bg-slate-950"
      >
        <p
          id="recreate-confirm-title"
          className="text-sm leading-6 break-words text-slate-800 dark:text-slate-100"
        >
          {format(t.growth.recreateConfirm, { title })}
        </p>
        <div className="mt-4 flex flex-col gap-2 sm:flex-row-reverse sm:justify-end">
          <Button type="button" autoFocus onClick={onEdit}>
            {t.growth.recreateConfirmEdit}
          </Button>
          <Button type="button" variant="secondary" onClick={onCreateNew}>
            {t.growth.recreateConfirmNew}
          </Button>
        </div>
      </div>
    </div>
  );
}

function RecreateHintFromDevice({ now }: { now?: Date }) {
  const [loaded, setLoaded] = useState<{
    records: readonly CreatedEventRecord[];
    organizerKeys: Record<string, string>;
    dismissedId: string | null;
  } | null>(null);

  useEffect(() => {
    // localStorage is empty during SSR. Read it after mount so the first HTML matches.
    // eslint-disable-next-line react-hooks/set-state-in-effect -- show the hint after mount so SSR stays banner-free
    setLoaded({
      records: readCreatedEvents(),
      organizerKeys: readOrganizerKeys(),
      dismissedId: readDismissedRecreateId(),
    });
  }, []);

  if (!loaded) return null;
  return (
    <RecreateHintList
      records={loaded.records}
      now={now ?? new Date()}
      organizerKeys={loaded.organizerKeys}
      dismissedId={loaded.dismissedId}
    />
  );
}

function RecreateHintList({
  records,
  now,
  organizerKeys,
  dismissedId,
}: {
  records: readonly CreatedEventRecord[];
  now: Date;
  organizerKeys: Readonly<Record<string, string>>;
  dismissedId: string | null;
}) {
  const [closedId, setClosedId] = useState<string | null>(null);
  const event = recreateHintEvent(records, now, closedId ?? dismissedId);
  if (!event) return null;
  return (
    <RecreateHintBanner
      event={event}
      organizerKey={organizerKeys[event.id] ?? null}
      onClose={() => {
        dismissRecreateHint(event.id);
        setClosedId(event.id);
        // The list next to this notice excluded this event. Let it come back.
        window.dispatchEvent(new Event(RECREATE_HINT_CHANGE_EVENT));
      }}
    />
  );
}

function RecreateHintBanner({
  event,
  organizerKey,
  onClose,
}: {
  event: CreatedEventRecord;
  organizerKey: string | null;
  onClose: () => void;
}) {
  const { t, locale, format } = useI18n();
  const href = recreateEditHref(locale, event.id, organizerKey);

  useEffect(() => {
    trackClientEvent("recreate_hint_view", { eventId: event.id });
  }, [event.id]);

  if (!href) return null;

  return (
    <section
      data-recreate-hint=""
      data-recreate-event-id={event.id}
      aria-labelledby="recreate-hint-text"
      className="mb-4 rounded-2xl border border-emerald-200 bg-emerald-50 px-3 py-3 sm:px-4 dark:border-emerald-900 dark:bg-emerald-950/40"
    >
      <p
        id="recreate-hint-text"
        className="text-sm leading-6 break-words text-emerald-950 dark:text-emerald-50"
      >
        {format(t.growth.recreateHint, { title: event.title })}
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <InternalLink
          href={href}
          data-recreate-hint-edit=""
          onClick={() => {
            trackClientEvent("recreate_hint_edit", { eventId: event.id });
          }}
          className={buttonVariants({ size: "sm" })}
        >
          {t.growth.recreateHintEdit}
        </InternalLink>
        <button
          type="button"
          onClick={onClose}
          className={buttonVariants({ variant: "outline", size: "sm" })}
        >
          {t.growth.recreateHintClose}
        </button>
      </div>
    </section>
  );
}
