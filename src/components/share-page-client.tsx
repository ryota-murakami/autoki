"use client";

import { useEffect, useMemo, useState } from "react";
import { format, parseISO } from "date-fns";
import { useI18n } from "@/lib/i18n/provider";
import { PageViewTracker } from "@/components/page-view-tracker";
import { trackClientEvent } from "@/lib/analytics-client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  detectTimezone,
  getDisplaySlots,
  groupSlotsByViewerDate,
  TIMEZONE_OPTIONS,
} from "@/lib/slots";

type EventData = {
  id: string;
  title: string;
  organizerTimezone: string;
  slotKeys: string[];
};

/** Availability picker grid for invitees on share page. @example <SharePageClient eventId="abc" /> */
export function SharePageClient({ eventId }: { eventId: string }) {
  const { t, format: fmt } = useI18n();
  const [event, setEvent] = useState<EventData | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [displayName, setDisplayName] = useState("");
  const [timezone, setTimezone] = useState("Asia/Tokyo");
  const [selectedSlots, setSelectedSlots] = useState<Set<string>>(new Set());
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setTimezone(detectTimezone());
  }, []);

  useEffect(() => {
    async function loadEvent() {
      try {
        const response = await fetch(`/api/events/${eventId}`);
        if (!response.ok) {
          setNotFound(true);
          return;
        }
        const data = (await response.json()) as EventData;
        setEvent(data);
        trackClientEvent("share_open", { eventId });
      } catch {
        setNotFound(true);
      } finally {
        setLoading(false);
      }
    }

    loadEvent();
  }, [eventId]);

  const displaySlots = useMemo(() => {
    if (!event) return [];
    return getDisplaySlots(event.slotKeys, event.organizerTimezone, timezone);
  }, [event, timezone]);

  const groupedSlots = useMemo(
    () => groupSlotsByViewerDate(displaySlots),
    [displaySlots],
  );

  const toggleSlot = (slotKey: string) => {
    setSelectedSlots((prev) => {
      const next = new Set(prev);
      if (next.has(slotKey)) next.delete(slotKey);
      else next.add(slotKey);
      return next;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!displayName.trim()) {
      setError(t.share.errors.nameRequired);
      return;
    }

    if (selectedSlots.size === 0) {
      setError(t.share.errors.slotsRequired);
      return;
    }

    setSubmitting(true);

    try {
      const response = await fetch(`/api/events/${eventId}/availability`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          displayName,
          slots: [...selectedSlots],
        }),
      });

      if (!response.ok) {
        const data = await response.json();
        if (data.error === "name_required") setError(t.share.errors.nameRequired);
        else if (data.error === "slots_required") setError(t.share.errors.slotsRequired);
        else setError(t.share.errors.generic);
        return;
      }

      setSubmitted(true);
    } catch {
      setError(t.share.errors.generic);
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-16 text-center text-slate-500">
        {t.share.loading}
      </div>
    );
  }

  if (notFound || !event) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-16 text-center text-slate-500">
        {t.share.notFound}
      </div>
    );
  }

  if (submitted) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-10 sm:px-6">
        <Card>
          <CardHeader>
            <CardTitle>{t.share.success.title}</CardTitle>
            <CardDescription>{t.share.success.description}</CardDescription>
          </CardHeader>
          <CardContent>
            <Button variant="outline" onClick={() => setSubmitted(false)} className="w-full">
              {t.share.success.update}
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
      <PageViewTracker path={`/e/${eventId}`} metadata={{ eventId }} />

      <div className="mb-8">
        <p className="text-sm font-medium text-emerald-600">{event.title}</p>
        <h1 className="mt-2 text-3xl font-bold text-slate-900 dark:text-white">{t.share.title}</h1>
        <p className="mt-2 text-slate-600 dark:text-slate-400">{t.share.subtitle}</p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        <Card>
          <CardContent className="grid gap-4 pt-6 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="displayName">{t.share.nameLabel}</Label>
              <Input
                id="displayName"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder={t.share.namePlaceholder}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="timezone">{t.share.timezoneLabel}</Label>
              <select
                id="timezone"
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
                className="flex h-11 w-full rounded-xl border border-slate-200 bg-white px-4 text-sm dark:border-slate-700 dark:bg-slate-950"
              >
                {TIMEZONE_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>
          </CardContent>
        </Card>

        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950">
          <div className="min-w-[640px] p-4">
            <div className="mb-4 flex items-center justify-between text-xs text-slate-500">
              <span>{t.share.yourTime}</span>
              <span>{t.share.organizerTime}: {event.organizerTimezone}</span>
            </div>

            {[...groupedSlots.entries()].map(([date, slots]) => (
              <div key={date} className="mb-6 last:mb-0">
                <h3 className="mb-3 text-sm font-semibold text-slate-700 dark:text-slate-200">
                  {format(parseISO(date), "M月d日 (EEE)")}
                </h3>
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-6">
                  {slots.map((slot) => {
                    const selected = selectedSlots.has(slot.slotKey);
                    return (
                      <button
                        key={slot.slotKey}
                        type="button"
                        onClick={() => toggleSlot(slot.slotKey)}
                        aria-pressed={selected}
                        className={`rounded-xl border px-2 py-3 text-left text-xs transition-colors ${
                          selected
                            ? "border-emerald-600 bg-emerald-600 text-white"
                            : "border-slate-200 hover:border-emerald-300 hover:bg-emerald-50 dark:border-slate-700 dark:hover:bg-emerald-950/30"
                        }`}
                      >
                        <div className="font-semibold">{slot.viewerLabel}</div>
                        <div className={selected ? "text-emerald-100" : "text-slate-500"}>
                          {slot.organizerLabel}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="sticky bottom-4 rounded-2xl border border-slate-200 bg-white/95 p-4 shadow-lg backdrop-blur dark:border-slate-700 dark:bg-slate-950/95">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-slate-600 dark:text-slate-300">
              {fmt(t.share.selectedCount, { count: selectedSlots.size })}
            </p>
            <Button type="submit" disabled={submitting} className="w-full sm:w-auto">
              {submitting ? t.share.submitting : t.share.submit}
            </Button>
          </div>
          {error && (
            <p className="mt-3 text-sm text-red-600 dark:text-red-400">{error}</p>
          )}
        </div>
      </form>
    </div>
  );
}
