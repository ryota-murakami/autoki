"use client";

import { useEffect, useMemo, useState } from "react";
import { useI18n } from "@/lib/i18n/provider";
import { trackClientEvent } from "@/lib/analytics-client";
import { AvailabilityGrid } from "@/components/availability-grid";
import { PageGuide } from "@/components/page-guide";
import { TimezoneSelect } from "@/components/timezone-select";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  clearStoredAnswer,
  readStoredAnswer,
  writeStoredAnswer,
} from "@/lib/answer-storage";
import {
  countAnsweredSlots,
  type SlotAnswers,
} from "@/lib/availability";
import {
  detectTimezone,
  getDisplaySlots,
} from "@/lib/slots";

type EventData = {
  id: string;
  title: string;
  organizerTimezone: string;
  slotKeys: string[];
};

/**
 * Availability picker for invitees, with yes / maybe / no and localStorage.
 *
 * A stored answer id shows 「回答済み・変更する」 instead of a blank form.
 *
 * @example <SharePageClient eventId="abc" />
 */
export function SharePageClient({ eventId }: { eventId: string }) {
  const { t, locale, format: fmt } = useI18n();
  const [event, setEvent] = useState<EventData | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [displayName, setDisplayName] = useState("");
  const [timezone, setTimezone] = useState(() => detectTimezone());
  const [answers, setAnswers] = useState<SlotAnswers>({});
  const [answerId, setAnswerId] = useState<string | null>(null);
  const [hasStoredAnswer, setHasStoredAnswer] = useState(false);
  const [editing, setEditing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);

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

        const stored = readStoredAnswer(eventId);
        if (!stored) return;

        const existing = await fetch(
          `/api/events/${eventId}/availability?answerId=${encodeURIComponent(stored.id)}`,
        );
        if (!existing.ok) {
          clearStoredAnswer(eventId);
          return;
        }
        const payload = (await existing.json()) as {
          id: string;
          displayName: string;
          answers: SlotAnswers;
        };
        setAnswerId(payload.id);
        setDisplayName(payload.displayName);
        setAnswers(payload.answers ?? stored.answers);
        setHasStoredAnswer(true);
        writeStoredAnswer(eventId, {
          id: payload.id,
          displayName: payload.displayName,
          answers: payload.answers ?? stored.answers,
        });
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

  const yesCount = Object.values(answers).filter((state) => state === "yes").length;
  const maybeCount = Object.values(answers).filter((state) => state === "maybe").length;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!displayName.trim()) {
      setError(t.share.errors.nameRequired);
      return;
    }

    if (countAnsweredSlots(answers) === 0) {
      setError(t.share.errors.slotsRequired);
      return;
    }

    setSubmitting(true);

    try {
      const response = await fetch(`/api/events/${eventId}/availability`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: answerId ?? undefined,
          displayName,
          answers,
        }),
      });

      const data = (await response.json()) as { error?: string; id?: string };

      if (!response.ok) {
        if (data.error === "name_required") setError(t.share.errors.nameRequired);
        else if (data.error === "slots_required") setError(t.share.errors.slotsRequired);
        else setError(t.share.errors.generic);
        return;
      }

      if (data.id) {
        setAnswerId(data.id);
        writeStoredAnswer(eventId, {
          id: data.id,
          displayName,
          answers,
        });
      }

      setHasStoredAnswer(true);
      setSubmitted(true);
      setEditing(false);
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

  if ((submitted || hasStoredAnswer) && !editing) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-6 sm:px-6 sm:py-10">
        <PageGuide title={t.guide.answer.title} steps={t.guide.answer.steps} />
        <Card>
          <CardHeader>
            <CardTitle>
              {submitted ? t.share.success.title : t.share.alreadyAnswered}
            </CardTitle>
            <CardDescription>
              {submitted ? t.share.success.description : displayName}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button
              variant="outline"
              onClick={() => {
                setSubmitted(false);
                setEditing(true);
              }}
              className="w-full"
            >
              {t.share.alreadyAnsweredCta}
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-6 sm:px-6 sm:py-10">
      <PageGuide title={t.guide.answer.title} steps={t.guide.answer.steps} />
      <div className="mb-4 sm:mb-8">
        <p className="text-sm font-medium text-emerald-600">{event.title}</p>
        <h1 className="mt-1 text-xl font-bold text-slate-900 sm:mt-2 sm:text-3xl dark:text-white">
          {t.share.title}
        </h1>
        <p className="mt-1 text-sm text-slate-600 sm:mt-2 sm:text-base dark:text-slate-400">
          {t.share.subtitle}
        </p>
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
              <TimezoneSelect
                id="timezone"
                value={timezone}
                extra={timezone}
                onChange={setTimezone}
              />
            </div>
          </CardContent>
        </Card>

        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
          <span className="font-medium">{t.share.legend}:</span>
          <span className="rounded-md bg-emerald-600 px-2 py-0.5 text-white">{t.share.yes}</span>
          <span className="rounded-md bg-amber-400 px-2 py-0.5 text-amber-950">{t.share.maybe}</span>
          <span className="rounded-md border border-slate-200 px-2 py-0.5 dark:border-slate-700">
            {t.share.no}
          </span>
          <span className="ml-auto text-slate-500">
            {t.share.organizerTime}: {event.organizerTimezone}
          </span>
        </div>

        <AvailabilityGrid
          displaySlots={displaySlots}
          answers={answers}
          locale={locale}
          labels={{ yes: t.share.yes, maybe: t.share.maybe, no: t.share.no }}
          onChange={setAnswers}
        />

        <div className="rounded-2xl border border-slate-200 bg-white p-3 sm:sticky sm:bottom-4 sm:z-30 sm:bg-white/95 sm:p-4 sm:shadow-lg sm:backdrop-blur dark:border-slate-700 dark:bg-slate-950 sm:dark:bg-slate-950/95">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-center text-sm text-slate-600 sm:text-left dark:text-slate-300">
              {fmt(t.share.selectedCount, { count: countAnsweredSlots(answers) })}
              {" · "}
              {fmt(t.share.selectedSummary, { yes: yesCount, maybe: maybeCount })}
            </p>
            <Button type="submit" disabled={submitting} className="w-full sm:w-auto">
              {submitting
                ? t.share.submitting
                : answerId
                  ? t.share.updateSubmit
                  : t.share.submit}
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
