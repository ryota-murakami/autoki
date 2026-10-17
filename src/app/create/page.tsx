"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { addDays, eachDayOfInterval, format, parseISO } from "date-fns";
import { Check, Copy, ExternalLink } from "lucide-react";
import { useI18n } from "@/lib/i18n/provider";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  detectTimezone,
  getDefaultDateRange,
  TIMEZONE_OPTIONS,
} from "@/lib/slots";

type CreateResult = {
  id: string;
  organizerKey: string;
  sharePath: string;
  resultsPath: string;
};

type DateMode = "range" | "specific";

/** Event creation form with date range/specific days and time window. @example <CreateEventForm /> */
export function CreateEventForm() {
  const { t } = useI18n();
  const defaultTz = useMemo(() => detectTimezone(), []);
  const defaultRange = useMemo(() => getDefaultDateRange("Asia/Tokyo"), []);

  const [title, setTitle] = useState("");
  const [timezone, setTimezone] = useState(defaultTz === "UTC" ? "Asia/Tokyo" : defaultTz);
  const [dateMode, setDateMode] = useState<DateMode>("range");
  const [rangeStart, setRangeStart] = useState(defaultRange.start);
  const [rangeEnd, setRangeEnd] = useState(defaultRange.end);
  const [specificDays, setSpecificDays] = useState<string[]>([]);
  const [timeStart, setTimeStart] = useState(9);
  const [timeEnd, setTimeEnd] = useState(18);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<CreateResult | null>(null);
  const [copiedField, setCopiedField] = useState<"share" | "results" | null>(null);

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

  const hourOptions = Array.from({ length: 24 }, (_, hour) => hour);

  const copyLink = async (path: string, field: "share" | "results") => {
    const url = `${window.location.origin}${path}`;
    await navigator.clipboard.writeText(url);
    setCopiedField(field);
    setTimeout(() => setCopiedField(null), 2000);
  };

  const toggleSpecificDay = (day: string) => {
    setSpecificDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day].sort(),
    );
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);

    if (!title.trim()) {
      setError(t.create.errors.titleRequired);
      return;
    }

    if (timeEnd <= timeStart) {
      setError(t.create.errors.timeInvalid);
      return;
    }

    if (dateMode === "specific" && specificDays.length === 0) {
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
          timeStart,
          timeEnd,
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

      setResult(data as CreateResult);
    } catch {
      setError(t.create.errors.generic);
    } finally {
      setLoading(false);
    }
  };

  if (result) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>{t.create.success.title}</CardTitle>
          <CardDescription>{title}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="space-y-2">
            <Label>{t.create.success.shareLabel}</Label>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-stretch">
              <Input readOnly value={`${window.location.origin}${result.sharePath}`} />
              <Button
                type="button"
                variant="secondary"
                className="w-full shrink-0 sm:w-auto"
                onClick={() => copyLink(result.sharePath, "share")}
              >
                {copiedField === "share" ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                {copiedField === "share" ? t.create.success.copied : t.create.success.copy}
              </Button>
            </div>
          </div>

          <div className="space-y-2">
            <Label>{t.create.success.resultsLabel}</Label>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-stretch">
              <Input readOnly value={`${window.location.origin}${result.resultsPath}`} />
              <Button
                type="button"
                variant="secondary"
                className="w-full shrink-0 sm:w-auto"
                onClick={() => copyLink(result.resultsPath, "results")}
              >
                {copiedField === "results" ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                {copiedField === "results" ? t.create.success.copied : t.create.success.copy}
              </Button>
            </div>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row">
            <Link href={result.sharePath} className="flex-1">
              <Button variant="outline" className="w-full">
                <ExternalLink className="h-4 w-4" />
                {t.create.success.openShare}
              </Button>
            </Link>
            <Link href={result.resultsPath} className="flex-1">
              <Button className="w-full">{t.create.success.openResults}</Button>
            </Link>
          </div>

          <Button variant="ghost" onClick={() => setResult(null)} className="w-full">
            {t.create.success.createAnother}
          </Button>
        </CardContent>
      </Card>
    );
  }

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
            <select
              id="timezone"
              value={timezone}
              onChange={(e) => setTimezone(e.target.value)}
              className="flex h-11 w-full rounded-xl border border-slate-200 bg-white px-4 text-base sm:text-sm dark:border-slate-700 dark:bg-slate-950"
            >
              {TIMEZONE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-3">
            <Label>{t.create.form.dateModeLabel}</Label>
            <div className="grid grid-cols-2 gap-2">
              {(["range", "specific"] as DateMode[]).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setDateMode(mode)}
                  className={`flex min-h-12 items-center justify-center rounded-xl border px-3 py-2 text-center text-sm font-medium leading-snug transition-colors ${
                    dateMode === mode
                      ? "border-emerald-600 bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200"
                      : "border-slate-200 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-900"
                  }`}
                >
                  {mode === "range"
                    ? t.create.form.dateModeRange
                    : t.create.form.dateModeSpecific}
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
          ) : (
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
                      {format(day, "M/d (EEE)", { locale: undefined })}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="space-y-2">
            <Label>{t.create.form.timeWindow}</Label>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="timeStart">{t.create.form.timeStart}</Label>
                <select
                  id="timeStart"
                  value={timeStart}
                  onChange={(e) => setTimeStart(Number(e.target.value))}
                  className="flex h-11 w-full rounded-xl border border-slate-200 bg-white px-4 text-base sm:text-sm dark:border-slate-700 dark:bg-slate-950"
                >
                  {hourOptions.map((hour) => (
                    <option key={hour} value={hour}>
                      {hour.toString().padStart(2, "0")}:00
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="timeEnd">{t.create.form.timeEnd}</Label>
                <select
                  id="timeEnd"
                  value={timeEnd}
                  onChange={(e) => setTimeEnd(Number(e.target.value))}
                  className="flex h-11 w-full rounded-xl border border-slate-200 bg-white px-4 text-base sm:text-sm dark:border-slate-700 dark:bg-slate-950"
                >
                  {hourOptions.map((hour) => (
                    <option key={hour} value={hour}>
                      {hour.toString().padStart(2, "0")}:00
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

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
export default function CreatePage() {
  return (
    <div className="mx-auto max-w-2xl px-4 py-6 sm:px-6 sm:py-10">
      <CreateEventForm />
    </div>
  );
}
