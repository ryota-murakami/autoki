"use client";

import { useEffect, useState } from "react";
import { useI18n } from "@/lib/i18n/provider";
import { DateField } from "@/components/date-picker";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { formatLocalizedDate } from "@/lib/dates";
import { labelForZone } from "@/lib/time-diff/cities";
import { nextComposerDefault } from "@/lib/create-dates";
import {
  calendarDateInTimeZone,
  defaultCreateDate,
  formatClockMinutes,
  formatClockRange,
  getDisplaySlots,
  listHalfHourMinutes,
  type DisplaySlot,
  type SlotOverlap,
} from "@/lib/slots";

type SlotEditErrorCode =
  | "invalid_slot"
  | "dates_required"
  | "slot_exists"
  | "not_a_candidate"
  | "confirmed_slot"
  | "last_slot"
  | "too_many"
  | "unauthorized"
  | "internal_error";

/**
 * Organizer controls for adding and removing candidates on the results page.
 *
 * Uses the same date and half-hour controls as the create form. Times are
 * written in the zone stored at creation, not the "show times in" zone.
 * Removing a slot that already has yes/maybe answers asks first and the API
 * drops only that slot.
 *
 * @param eventId - Public event id.
 * @param organizerKey - Secret from the results URL.
 * @param onChanged - Reloads results after a successful edit.
 * @example
 * ```tsx
 * <CandidateSlotsEditor eventId="abc" organizerKey="secret" ... />
 * ```
 */
export function CandidateSlotsEditor({
  eventId,
  organizerKey,
  organizerTimezone,
  viewerTimezone,
  dateMode,
  legacyHourly,
  windowStart,
  windowEnd,
  slotDurationMinutes,
  confirmedSlot,
  displaySlots,
  overlaps,
  onChanged,
  expanded = false,
  embedded = false,
}: {
  eventId: string;
  organizerKey: string;
  organizerTimezone: string;
  viewerTimezone: string;
  dateMode: string;
  legacyHourly: boolean;
  windowStart: number | null;
  windowEnd: number | null;
  slotDurationMinutes: number;
  confirmedSlot: string | null;
  displaySlots: DisplaySlot[];
  overlaps: SlotOverlap[];
  onChanged: () => Promise<void>;
  /** Edit page keeps the controls open. The results page no longer mounts this. */
  expanded?: boolean;
  /** Settings card already frames the block. Skip the second card chrome. */
  embedded?: boolean;
}) {
  const { t, locale, format: fmt } = useI18n();
  const copy = t.results.candidates;
  const today = calendarDateInTimeZone(organizerTimezone);
  // Day after the last candidate, at the event start. Tomorrow at 10:00 ignores this event.
  const composer = nextComposerDefault(
    {
      slotKeys: displaySlots.map((slot) => slot.slotKey),
      timeStartMinutes: windowStart,
    },
    defaultCreateDate(organizerTimezone, new Date(), 10 * 60),
  );
  const [date, setDate] = useState(() => composer.date);
  const [timeMinutes, setTimeMinutes] = useState(() => composer.minutes);
  const [open, setOpen] = useState(expanded);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmingKey, setConfirmingKey] = useState<string | null>(null);

  useEffect(() => {
    const openFromHash = () => {
      if (window.location.hash === "#candidates") setOpen(true);
    };
    const onClick = (event: MouseEvent) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      // A second click while the hash is already set does not fire hashchange.
      if (target.closest("a[href='#candidates']")) setOpen(true);
    };
    openFromHash();
    window.addEventListener("hashchange", openFromHash);
    document.addEventListener("click", onClick);
    return () => {
      window.removeEventListener("hashchange", openFromHash);
      document.removeEventListener("click", onClick);
    };
  }, []);

  const timeOptions = legacyHourly
    ? listHalfHourMinutes(false).filter((minutes) => minutes % 60 === 0)
    : listHalfHourMinutes(false);
  const zoneLabel = labelForZone(organizerTimezone, locale);
  const canAddDay = dateMode !== "datetimes" && windowStart != null && windowEnd != null;

  const errorText = (code: string): string => {
    if (code === "slot_exists") return copy.exists;
    if (code === "last_slot") return copy.lastSlot;
    if (code === "confirmed_slot") return copy.confirmedLocked;
    if (code === "invalid_slot" || code === "dates_required" || code === "not_a_candidate" || code === "too_many") {
      return copy.invalid;
    }
    return copy.failed;
  };

  const postEdit = async (body: Record<string, unknown>) => {
    setPending(true);
    setError(null);
    try {
      const response = await fetch(`/api/events/${eventId}/slots`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key: organizerKey, ...body }),
      });
      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as {
          error?: SlotEditErrorCode;
        } | null;
        setError(errorText(payload?.error ?? "internal_error"));
        return;
      }
      setConfirmingKey(null);
      await onChanged();
    } catch {
      setError(copy.failed);
    } finally {
      setPending(false);
    }
  };

  const addSlot = () => {
    if (!date) return;
    const hour = Math.floor(timeMinutes / 60);
    const minute = timeMinutes % 60;
    const key = `${date}T${hour.toString().padStart(2, "0")}:${minute.toString().padStart(2, "0")}`;
    void postEdit({ action: "add", slotKeys: [key] });
  };

  const addDay = () => {
    if (!date) return;
    void postEdit({ action: "addDays", days: [date] });
  };

  const removeSlot = (slotKey: string, needsConfirm: boolean) => {
    if (needsConfirm && confirmingKey !== slotKey) {
      setConfirmingKey(slotKey);
      return;
    }
    void postEdit({ action: "remove", slotKey });
  };

  return (
    <Card
      id="candidates"
      className={embedded ? "scroll-mt-24 border-0 bg-transparent shadow-none" : "mb-6 scroll-mt-24"}
      data-candidates-open={open ? "" : undefined}
    >
      <CardHeader>
        <CardTitle>
          {expanded ? (
            copy.title
          ) : (
            <button
              type="button"
              className="flex w-full items-center justify-between gap-3 text-left"
              aria-expanded={open}
              aria-controls="candidate-editor-panel"
              onClick={() => setOpen((value) => !value)}
            >
              <span>{copy.title}</span>
              <span aria-hidden className="text-lg leading-none text-slate-500 dark:text-slate-400">
                {open ? "−" : "+"}
              </span>
            </button>
          )}
        </CardTitle>
        {open ? <CardDescription>{copy.hint}</CardDescription> : null}
      </CardHeader>
      {open ? (
      <CardContent id="candidate-editor-panel" className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-[1fr_8rem_auto]">
          <div className="space-y-2">
            <Label htmlFor="candidate-date">
              {copy.date} ({zoneLabel})
            </Label>
            <DateField id="candidate-date" value={date} today={today} onChange={setDate} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="candidate-time">{copy.time}</Label>
            <select
              id="candidate-time"
              value={timeMinutes}
              onChange={(event) => setTimeMinutes(Number(event.target.value))}
              className="flex h-11 w-full rounded-xl border border-slate-200 bg-white px-4 text-base sm:text-sm dark:border-slate-700 dark:bg-slate-950"
            >
              {timeOptions.map((minutes) => (
                <option key={minutes} value={minutes}>
                  {formatClockMinutes(minutes)}
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-end">
            <Button
              type="button"
              className="w-full"
              disabled={pending || !date}
              data-add-slot
              onClick={addSlot}
            >
              {pending ? copy.pending : copy.addSlot}
            </Button>
          </div>
        </div>

        {canAddDay ? (
          <div className="space-y-2">
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {fmt(copy.addDayHint, {
                start: formatClockMinutes(windowStart),
                end: formatClockMinutes(windowEnd),
                duration: slotDurationMinutes,
                zone: zoneLabel,
              })}
            </p>
            <Button
              type="button"
              variant="secondary"
              className="w-full sm:w-auto"
              disabled={pending || !date}
              data-add-day
              onClick={addDay}
            >
              {copy.addDay}
            </Button>
          </div>
        ) : null}

        {error ? (
          <p className="text-sm text-red-600 dark:text-red-400" role="alert">
            {error}
          </p>
        ) : null}

        <ul className="space-y-2">
          {displaySlots.map((slot) => {
            const overlap = overlaps.find((item) => item.slotKey === slot.slotKey);
            const marked = (overlap?.yesCount ?? 0) + (overlap?.maybeCount ?? 0) > 0;
            const locked = confirmedSlot === slot.slotKey;
            const confirming = confirmingKey === slot.slotKey;
            return (
              <li
                key={slot.slotKey}
                className={
                  locked
                    ? // The locked note is long. Stack it under the date on a phone so the date stays one line.
                      "flex flex-col items-stretch gap-1 rounded-xl border border-slate-200 px-3 py-2 text-sm sm:flex-row sm:items-center sm:justify-between sm:gap-2 dark:border-slate-700"
                    : "flex flex-row items-center justify-between gap-2 rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700"
                }
                data-candidate-slot={slot.slotKey}
                data-candidate-locked={locked ? "" : undefined}
              >
                <span className="min-w-0 break-words">
                  {formatLocalizedDate(slot.viewerDate, locale)}{" "}
                  {formatClockRange(slot.viewerTime, slotDurationMinutes)}
                  {viewerTimezone !== organizerTimezone ? (
                    <span className="text-slate-500 dark:text-slate-400"> · {slot.organizerLabel}</span>
                  ) : null}
                  {locked ? ` · ${t.calendar.confirmed}` : ""}
                </span>
                {locked ? (
                  <p className="text-xs leading-5 text-slate-500 sm:max-w-[16rem] sm:shrink-0 sm:text-right dark:text-slate-400">
                    {copy.confirmedLocked}
                  </p>
                ) : confirming ? (
                  <div className="flex shrink-0 flex-col items-end gap-2 sm:flex-row sm:items-center">
                    <p className="text-xs text-slate-600 dark:text-slate-300">{copy.confirmRemove}</p>
                    <div className="flex gap-2">
                      <Button
                        type="button"
                        size="sm"
                        disabled={pending}
                        data-confirm-remove={slot.slotKey}
                        onClick={() => removeSlot(slot.slotKey, true)}
                      >
                        {copy.confirmRemoveYes}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        disabled={pending}
                        onClick={() => setConfirmingKey(null)}
                      >
                        {copy.cancel}
                      </Button>
                    </div>
                  </div>
                ) : (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="w-auto shrink-0"
                    disabled={pending}
                    data-remove-slot={slot.slotKey}
                    onClick={() => removeSlot(slot.slotKey, marked)}
                  >
                    {copy.remove}
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      </CardContent>
      ) : null}
    </Card>
  );
}

type EditResultsPayload = {
  event: {
    dateMode?: string;
    organizerTimezone: string;
    legacyHourly?: boolean;
    windowStart?: number | null;
    windowEnd?: number | null;
    slotDurationMinutes?: number;
    confirmedSlot?: string | null;
    slotKeys?: string[];
  };
  overlaps: SlotOverlap[];
};

/**
 * Candidate add and remove on the settings page.
 *
 * {@link CreateEventForm} renders this inside the settings card when answers
 * already exist. It loads the results payload, so the list matches the live
 * slots. An unlocked event edits times in the form instead.
 *
 * @param eventId - Public event id.
 * @param organizerKey - Secret from the edit URL.
 * @example
 * ```tsx
 * <EditCandidates eventId="abc" organizerKey="secret" />
 * ```
 */
export function EditCandidates({
  eventId,
  organizerKey,
  embedded = false,
}: {
  eventId: string;
  organizerKey: string;
  /** Inside the settings card. Drops the extra card chrome. */
  embedded?: boolean;
}) {
  const [payload, setPayload] = useState<EditResultsPayload | null>(null);
  const [token, setToken] = useState(0);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const response = await fetch(
          `/api/events/${eventId}/results?key=${encodeURIComponent(organizerKey)}`,
        );
        if (!response.ok) return;
        const data = (await response.json()) as EditResultsPayload;
        if (!cancelled) setPayload(data);
      } catch {
        // The settings form still saves. Adding a time can wait for a reload.
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [eventId, organizerKey, token]);

  if (!payload || payload.event.dateMode === "fixed") return null;
  const organizerTimezone = payload.event.organizerTimezone;
  const slotKeys = payload.event.slotKeys ?? [];

  return (
    <CandidateSlotsEditor
      expanded
      embedded={embedded}
      eventId={eventId}
      organizerKey={organizerKey}
      organizerTimezone={organizerTimezone}
      viewerTimezone={organizerTimezone}
      dateMode={payload.event.dateMode ?? "range"}
      legacyHourly={payload.event.legacyHourly ?? false}
      windowStart={payload.event.windowStart ?? null}
      windowEnd={payload.event.windowEnd ?? null}
      slotDurationMinutes={payload.event.slotDurationMinutes ?? 60}
      confirmedSlot={payload.event.confirmedSlot ?? null}
      displaySlots={getDisplaySlots(slotKeys, organizerTimezone, organizerTimezone)}
      overlaps={payload.overlaps ?? []}
      onChanged={async () => {
        setToken((value) => value + 1);
      }}
    />
  );
}
