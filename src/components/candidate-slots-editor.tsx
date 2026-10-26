"use client";

import { useState } from "react";
import { useI18n } from "@/lib/i18n/provider";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatLocalizedDate } from "@/lib/dates";
import { labelForZone } from "@/lib/time-diff/cities";
import {
  calendarDateInTimeZone,
  formatClockMinutes,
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
}) {
  const { t, locale, format: fmt } = useI18n();
  const copy = t.results.candidates;
  const [date, setDate] = useState(() => calendarDateInTimeZone(organizerTimezone));
  const [timeMinutes, setTimeMinutes] = useState(10 * 60);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmingKey, setConfirmingKey] = useState<string | null>(null);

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
    <Card className="mb-6">
      <CardHeader>
        <CardTitle>{copy.title}</CardTitle>
        <CardDescription>{copy.hint}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-[1fr_8rem_auto]">
          <div className="space-y-2">
            <Label htmlFor="candidate-date">
              {copy.date} ({zoneLabel})
            </Label>
            <Input
              id="candidate-date"
              type="date"
              value={date}
              onChange={(event) => setDate(event.target.value)}
            />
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
            <p className="text-sm text-slate-500">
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

        <ul className="max-h-80 space-y-2 overflow-y-auto">
          {displaySlots.map((slot) => {
            const overlap = overlaps.find((item) => item.slotKey === slot.slotKey);
            const marked = (overlap?.yesCount ?? 0) + (overlap?.maybeCount ?? 0) > 0;
            const locked = confirmedSlot === slot.slotKey;
            const confirming = confirmingKey === slot.slotKey;
            return (
              <li
                key={slot.slotKey}
                className="flex flex-col gap-2 rounded-xl border border-slate-200 px-3 py-2 text-sm sm:flex-row sm:items-center sm:justify-between dark:border-slate-700"
                data-candidate-slot={slot.slotKey}
              >
                <span className="min-w-0 break-words">
                  {formatLocalizedDate(slot.viewerDate, locale)} {slot.viewerTime}
                  {viewerTimezone !== organizerTimezone ? (
                    <span className="text-slate-500"> · {slot.organizerLabel}</span>
                  ) : null}
                  {locked ? ` · ${t.calendar.confirmed}` : ""}
                </span>
                {locked ? (
                  <p className="text-xs text-slate-500 sm:max-w-[16rem] sm:text-right">
                    {copy.confirmedLocked}
                  </p>
                ) : confirming ? (
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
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
                    className="w-full sm:w-auto"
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
    </Card>
  );
}
