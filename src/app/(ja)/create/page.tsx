"use client";

import { Suspense, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { addDays, eachDayOfInterval, format, parseISO } from "date-fns";
import { useI18n } from "@/lib/i18n/provider";
import { PageGuide } from "@/components/page-guide";
import { TimezoneSelect } from "@/components/timezone-select";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { parseCreatePrefill } from "@/lib/create-prefill";
import { localizeReturnedPath } from "@/lib/i18n/paths";
import { formatLocalizedDate } from "@/lib/dates";
import { labelForZone } from "@/lib/time-diff/cities";
import {
  detectTimezone,
  formatClockMinutes,
  getDefaultDateRange,
  listHalfHourMinutes,
  SLOT_DURATION_MINUTES,
  type DateMode,
  type SlotDurationMinutes,
} from "@/lib/slots";

/**
 * Event creation form: range × slots, specific days, or individual datetimes.
 *
 * On success, {@link useRouter} replaces to `/e/:id/created?key=` so a
 * refresh still shows the share and results links.
 *
 * @example <CreateEventForm />
 */
export function CreateEventForm() {
  const { t, locale, format: fmt } = useI18n();
  const router = useRouter();
  const searchParams = useSearchParams();
  const prefill = useMemo(
    () => parseCreatePrefill(searchParams.toString()),
    [searchParams],
  );
  const defaultTz = useMemo(() => detectTimezone(), []);
  const defaultRange = useMemo(() => getDefaultDateRange(defaultTz === "UTC" ? "Asia/Tokyo" : defaultTz), [defaultTz]);

  const [title, setTitle] = useState(prefill.title ?? "");
  // Pair pages pass ?tz= so the organizer zone is the city the visitor just compared.
  const [timezone, setTimezone] = useState(
    prefill.timezone ?? (defaultTz === "UTC" ? "Asia/Tokyo" : defaultTz),
  );
  const [dateMode, setDateMode] = useState<DateMode>("range");
  const [rangeStart, setRangeStart] = useState(defaultRange.start);
  const [rangeEnd, setRangeEnd] = useState(defaultRange.end);
  const [specificDays, setSpecificDays] = useState<string[]>([]);
  const [specificDatetimes, setSpecificDatetimes] = useState<string[]>([]);
  const [newDate, setNewDate] = useState(defaultRange.start);
  const [newTimeMinutes, setNewTimeMinutes] = useState(10 * 60);
  const [slotDuration, setSlotDuration] = useState<SlotDurationMinutes>(60);
  const [timeStartMinutes, setTimeStartMinutes] = useState(9 * 60);
  const [timeEndMinutes, setTimeEndMinutes] = useState(18 * 60);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const candidateDays = useMemo(() => {
    if (dateMode !== "specific") return [];
    try {
      return eachDayOfInterval({
        start: parseISO(rangeStart),
        end: addDays(parseISO(rangeStart), 13),
      });
    } catch {
      return [];
    }
  }, [dateMode, rangeStart]);

  const startOptions = listHalfHourMinutes(false);
  const endOptions = listHalfHourMinutes(true).filter((minutes) => minutes > 0);

  const toggleSpecificDay = (day: string) => {
    setSpecificDays((prev) =>
      prev.includes(day) ? prev.filter((item) => item !== day) : [...prev, day].sort(),
    );
  };

  const addDatetime = () => {
    if (!newDate) return;
    const hour = Math.floor(newTimeMinutes / 60);
    const minute = newTimeMinutes % 60;
    const key = `${newDate}T${hour.toString().padStart(2, "0")}:${minute.toString().padStart(2, "0")}`;
    setSpecificDatetimes((prev) =>
      prev.includes(key) ? prev : [...prev, key].sort(),
    );
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);

    if (!title.trim()) {
      setError(t.create.errors.titleRequired);
      return;
    }

    if (dateMode !== "datetimes" && timeEndMinutes <= timeStartMinutes) {
      setError(t.create.errors.timeInvalid);
      return;
    }

    if (dateMode === "specific" && specificDays.length === 0) {
      setError(t.create.errors.datesRequired);
      return;
    }

    if (dateMode === "datetimes" && specificDatetimes.length === 0) {
      setError(t.create.errors.datesRequired);
      return;
    }

    setLoading(true);

    try {
      const response = await fetch("/api/events", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          organizerTimezone: timezone,
          dateMode,
          rangeStart: dateMode === "range" ? rangeStart : undefined,
          rangeEnd: dateMode === "range" ? rangeEnd : undefined,
          specificDays: dateMode === "specific" ? specificDays : undefined,
          specificDatetimes: dateMode === "datetimes" ? specificDatetimes : undefined,
          timeStartMinutes: dateMode === "datetimes" ? undefined : timeStartMinutes,
          timeEndMinutes: dateMode === "datetimes" ? undefined : timeEndMinutes,
          slotDurationMinutes: slotDuration,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        if (data.error === "title_required") setError(t.create.errors.titleRequired);
        else if (data.error === "dates_required") setError(t.create.errors.datesRequired);
        else if (data.error === "time_invalid") setError(t.create.errors.timeInvalid);
        else setError(t.create.errors.generic);
        return;
      }

      const createdPath =
        typeof data.createdPath === "string"
          ? data.createdPath
          : `/e/${data.id}/created?key=${encodeURIComponent(data.organizerKey)}`;
      // The API returns the Japanese path. English UI shares `/en/e/...`.
      router.replace(localizeReturnedPath(createdPath, locale));
    } catch {
      setError(t.create.errors.generic);
    } finally {
      setLoading(false);
    }
  };

  const modes: { id: DateMode; label: string }[] = [
    { id: "range", label: t.create.form.dateModeRange },
    { id: "specific", label: t.create.form.dateModeSpecific },
    { id: "datetimes", label: t.create.form.dateModeDatetimes },
  ];

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t.create.title}</CardTitle>
        <CardDescription>{t.create.subtitle}</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="space-y-2">
            <Label htmlFor="title">{t.create.form.titleLabel}</Label>
            <Input
              id="title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={t.create.form.titlePlaceholder}
              required
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="timezone">{t.create.form.timezoneLabel}</Label>
            <TimezoneSelect
              id="timezone"
              value={timezone}
              extra={[timezone, prefill.withTimezone]}
              onChange={setTimezone}
            />
            {prefill.timezone ? (
              <p className="text-sm leading-6 text-emerald-800 dark:text-emerald-200">
                {prefill.withTimezone
                  ? fmt(t.create.prefillWith, {
                      zone: labelForZone(prefill.timezone, locale),
                      guest: labelForZone(prefill.withTimezone, locale),
                    })
                  : fmt(t.create.prefill, {
                      zone: labelForZone(prefill.timezone, locale),
                    })}
              </p>
            ) : null}
          </div>

          <div className="space-y-3">
            <Label>{t.create.form.dateModeLabel}</Label>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              {modes.map((mode) => (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => setDateMode(mode.id)}
                  className={`flex min-h-12 items-center justify-center rounded-xl border px-3 py-2 text-center text-sm font-medium leading-snug transition-colors ${
                    dateMode === mode.id
                      ? "border-emerald-600 bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200"
                      : "border-slate-200 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-900"
                  }`}
                >
                  {mode.label}
                </button>
              ))}
            </div>
          </div>

          {dateMode === "range" ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="rangeStart">{t.create.form.rangeStart}</Label>
                <Input
                  id="rangeStart"
                  type="date"
                  value={rangeStart}
                  onChange={(e) => setRangeStart(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="rangeEnd">{t.create.form.rangeEnd}</Label>
                <Input
                  id="rangeEnd"
                  type="date"
                  value={rangeEnd}
                  onChange={(e) => setRangeEnd(e.target.value)}
                  required
                />
              </div>
            </div>
          ) : null}

          {dateMode === "specific" ? (
            <div className="space-y-2">
              <Label>{t.create.form.specificDays}</Label>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {candidateDays.map((day) => {
                  const value = format(day, "yyyy-MM-dd");
                  const selected = specificDays.includes(value);
                  return (
                    <button
                      key={value}
                      type="button"
                      onClick={() => toggleSpecificDay(value)}
                      className={`rounded-xl border px-3 py-2 text-sm transition-colors ${
                        selected
                          ? "border-emerald-600 bg-emerald-600 text-white"
                          : "border-slate-200 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-900"
                      }`}
                    >
                      {formatLocalizedDate(day, locale)}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}

          {dateMode === "datetimes" ? (
            <div className="space-y-3">
              <Label>{t.create.form.datetimesLabel}</Label>
              <div className="grid gap-3 sm:grid-cols-[1fr_8rem_auto]">
                <div className="space-y-2">
                  <Label htmlFor="newDate">{t.create.form.datetimeDate}</Label>
                  <Input
                    id="newDate"
                    type="date"
                    value={newDate}
                    onChange={(e) => setNewDate(e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="newTime">{t.create.form.datetimeTime}</Label>
                  <select
                    id="newTime"
                    value={newTimeMinutes}
                    onChange={(e) => setNewTimeMinutes(Number(e.target.value))}
                    className="flex h-11 w-full rounded-xl border border-slate-200 bg-white px-4 text-base sm:text-sm dark:border-slate-700 dark:bg-slate-950"
                  >
                    {startOptions.map((minutes) => (
                      <option key={minutes} value={minutes}>
                        {formatClockMinutes(minutes)}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex items-end">
                  <Button type="button" variant="secondary" className="w-full" onClick={addDatetime}>
                    {t.create.form.addDatetime}
                  </Button>
                </div>
              </div>
              {specificDatetimes.length === 0 ? (
                <p className="text-sm text-slate-500">{t.create.form.emptyDatetimes}</p>
              ) : (
                <ul className="space-y-2">
                  {specificDatetimes.map((key) => {
                    const [date, time] = key.split("T");
                    return (
                      <li
                        key={key}
                        className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700"
                      >
                        <span>
                          {formatLocalizedDate(date, locale)} {time}
                        </span>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() =>
                            setSpecificDatetimes((prev) => prev.filter((item) => item !== key))
                          }
                        >
                          {t.create.form.removeDatetime}
                        </Button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          ) : null}

          {dateMode !== "datetimes" ? (
            <>
              <div className="space-y-2">
                <Label>{t.create.form.slotDuration}</Label>
                <div className="grid grid-cols-4 gap-2">
                  {SLOT_DURATION_MINUTES.map((minutes) => (
                    <button
                      key={minutes}
                      type="button"
                      onClick={() => setSlotDuration(minutes)}
                      className={`min-h-11 rounded-xl border text-sm font-medium ${
                        slotDuration === minutes
                          ? "border-emerald-600 bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200"
                          : "border-slate-200 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-900"
                      }`}
                    >
                      {fmt(t.create.form.durationMinutes, { count: minutes })}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <Label>{t.create.form.timeWindow}</Label>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="timeStart">{t.create.form.timeStart}</Label>
                    <select
                      id="timeStart"
                      value={timeStartMinutes}
                      onChange={(e) => setTimeStartMinutes(Number(e.target.value))}
                      className="flex h-11 w-full rounded-xl border border-slate-200 bg-white px-4 text-base sm:text-sm dark:border-slate-700 dark:bg-slate-950"
                    >
                      {startOptions.map((minutes) => (
                        <option key={minutes} value={minutes}>
                          {formatClockMinutes(minutes)}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="timeEnd">{t.create.form.timeEnd}</Label>
                    <select
                      id="timeEnd"
                      value={timeEndMinutes}
                      onChange={(e) => setTimeEndMinutes(Number(e.target.value))}
                      className="flex h-11 w-full rounded-xl border border-slate-200 bg-white px-4 text-base sm:text-sm dark:border-slate-700 dark:bg-slate-950"
                    >
                      {endOptions.map((minutes) => (
                        <option key={minutes} value={minutes}>
                          {formatClockMinutes(minutes)}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>
            </>
          ) : null}

          {error && (
            <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-300">
              {error}
            </p>
          )}

          <Button type="submit" className="w-full" disabled={loading}>
            {loading ? t.create.form.submitting : t.create.form.submit}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

/** Create event page wrapper. @example export default function CreatePage() */
function CreatePageContent() {
  const { t } = useI18n();

  return (
    <div className="mx-auto max-w-2xl px-4 py-6 sm:px-6 sm:py-10">
      <PageGuide title={t.guide.create.title} steps={t.guide.create.steps} />
      <CreateEventForm />
    </div>
  );
}

/** Create event page wrapper. Query prefill suspends until the URL is ready. */
export default function CreatePage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-2xl px-4 py-10 text-sm text-slate-500">…</div>
      }
    >
      <CreatePageContent />
    </Suspense>
  );
}
