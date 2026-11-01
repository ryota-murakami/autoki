"use client";

import { useEffect, useMemo, useState } from "react";
import { useI18n } from "@/lib/i18n/provider";
import { trackClientEvent } from "@/lib/analytics-client";
import { AvailabilityAnswerForm } from "@/components/availability-answer-form";
import { FixedAttendanceForm } from "@/components/fixed-attendance-form";
import { BestSlotCalendarList } from "@/components/best-slot-calendar-list";
import { ConfirmedSchedule } from "@/components/confirmed-schedule";
import { PageGuide } from "@/components/page-guide";
import { ParticipantCreateCta, ParticipantFooter } from "@/components/participant-prompts";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { absoluteEventUrl } from "@/lib/calendar";
import { eventPath } from "@/lib/i18n/paths";
import {
  clearStoredAnswer,
  readStoredAnswer,
  writeStoredAnswer,
} from "@/lib/answer-storage";
import {
  ANSWER_GRID_VERSION,
  countAnsweredSlots,
  countChosenAnswers,
  markUntouchedAsUnanswered,
  type SlotAnswers,
} from "@/lib/availability";
import type { FixedBlock } from "@/lib/fixed-attendance";
import { useWindowOrigin } from "@/lib/use-window-origin";
import {
  detectTimezone,
  getDisplaySlots,
  type PublicBestSlot,
} from "@/lib/slots";

type EventData = {
  id: string;
  title: string;
  organizerTimezone: string;
  dateMode: string;
  fixedBlocks: FixedBlock[];
  slotKeys: string[];
  slotDurationMinutes: number;
  confirmedSlot: string | null;
};

/**
 * Availability picker for invitees, with yes / maybe / no and localStorage.
 *
 * A stored answer id shows 「回答済み・変更する」 instead of a blank form.
 *
 * @example <SharePageClient eventId="abc" />
 */
export function SharePageClient({ eventId }: { eventId: string }) {
  const { t, locale } = useI18n();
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
  const [bestSlots, setBestSlots] = useState<PublicBestSlot[]>([]);
  const origin = useWindowOrigin();

  useEffect(() => {
    async function loadEvent() {
      try {
        const response = await fetch(`/api/events/${eventId}`);
        if (!response.ok) {
          setNotFound(true);
          return;
        }
        const data = (await response.json()) as EventData;
        setEvent({
          ...data,
          dateMode: data.dateMode ?? "range",
          fixedBlocks: data.fixedBlocks ?? [],
          slotDurationMinutes: data.slotDurationMinutes ?? 60,
          confirmedSlot: data.confirmedSlot ?? null,
        });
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

  const showSaved = (submitted || hasStoredAnswer) && !editing;

  useEffect(() => {
    if (!showSaved) return;
    let cancelled = false;

    async function loadHighlights() {
      try {
        const response = await fetch(`/api/events/${eventId}/highlights`);
        if (!response.ok || cancelled) return;
        const payload = (await response.json()) as {
          confirmedSlot: string | null;
          bestSlots: PublicBestSlot[];
        };
        if (cancelled) return;
        setBestSlots(payload.bestSlots ?? []);
        setEvent((current) =>
          current
            ? { ...current, confirmedSlot: payload.confirmedSlot ?? null }
            : current,
        );
      } catch {
        // The banner still uses confirmedSlot from the event payload.
      }
    }

    loadHighlights();
    return () => {
      cancelled = true;
    };
  }, [eventId, showSaved]);

  const displaySlots = useMemo(() => {
    if (!event) return [];
    return getDisplaySlots(event.slotKeys, event.organizerTimezone, timezone);
  }, [event, timezone]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!displayName.trim()) {
      setError(t.share.errors.nameRequired);
      return;
    }

    const fixed = event?.dateMode === "fixed";
    if (fixed) {
      const missing = (event?.fixedBlocks ?? []).some((block) => {
        const state = answers[block.slotKey];
        return state !== "yes" && state !== "no" && state !== "maybe";
      });
      if (missing || countChosenAnswers(answers) === 0) {
        setError(t.share.fixed.needChoice);
        return;
      }
    } else if (countAnsweredSlots(answers) === 0) {
      setError(t.share.errors.slotsRequired);
      return;
    }

    if (!event) return;

    setSubmitting(true);

    try {
      // Grey cells are stored as 未回答, not omitted (omission still means 不可 on old rows).
      const submittedAnswers = markUntouchedAsUnanswered(answers, event.slotKeys);
      const response = await fetch(`/api/events/${eventId}/availability`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: answerId ?? undefined,
          displayName,
          answers: submittedAnswers,
          answersVersion: ANSWER_GRID_VERSION,
        }),
      });

      const data = (await response.json()) as { error?: string; id?: string };

      if (!response.ok) {
        if (data.error === "name_required") setError(t.share.errors.nameRequired);
        else if (data.error === "name_too_long") setError(t.share.errors.nameTooLong);
        else if (data.error === "slots_required") setError(t.share.errors.slotsRequired);
        else if (data.error === "rate_limited") setError(t.share.errors.rateLimited);
        else setError(t.share.errors.generic);
        return;
      }

      if (data.id) {
        setAnswerId(data.id);
        writeStoredAnswer(eventId, {
          id: data.id,
          displayName,
          answers: submittedAnswers,
        });
        setAnswers(submittedAnswers);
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
      <ParticipantShell className="mx-auto max-w-4xl px-4 py-16 text-center text-slate-500">
        {t.share.loading}
      </ParticipantShell>
    );
  }

  if (notFound || !event) {
    return (
      <ParticipantShell className="mx-auto max-w-4xl px-4 py-16 text-center text-slate-500">
        {t.share.notFound}
      </ParticipantShell>
    );
  }

  const eventUrl = absoluteEventUrl(origin, eventPath(event.id, locale));
  const confirmed = event.confirmedSlot ? (
    <ConfirmedSchedule
      title={event.title}
      slotKey={event.confirmedSlot}
      organizerTimezone={event.organizerTimezone}
      viewerTimezone={timezone}
      durationMinutes={event.slotDurationMinutes}
      eventId={event.id}
      eventUrl={eventUrl}
    />
  ) : null;

  // Answered participants are the people most likely to host the next poll.
  if ((submitted || hasStoredAnswer) && !editing) {
    return (
      <ParticipantShell className="mx-auto max-w-2xl px-4 py-6 sm:px-6 sm:py-10">
        {confirmed}
        <Card>
          <CardHeader>
            <p className="text-sm font-medium text-emerald-600">{event.title}</p>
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
        {event.dateMode === "fixed" || event.confirmedSlot ? null : (
          <BestSlotCalendarList
            slots={bestSlots}
            organizerTimezone={event.organizerTimezone}
            viewerTimezone={timezone}
            durationMinutes={event.slotDurationMinutes}
            awaitingConfirm
          />
        )}
        <ParticipantCreateCta />
      </ParticipantShell>
    );
  }

  if (event.dateMode === "fixed") {
    return (
      <ParticipantShell className="mx-auto max-w-lg px-4 py-6 sm:px-6 sm:py-10">
        <FixedAttendanceForm
          eventTitle={event.title}
          blocks={event.fixedBlocks}
          organizerTimezone={event.organizerTimezone}
          viewerTimezone={timezone}
          onViewerTimezoneChange={setTimezone}
          displayName={displayName}
          onDisplayNameChange={setDisplayName}
          answers={answers}
          onAnswersChange={setAnswers}
          submitting={submitting}
          error={error}
          onSubmit={handleSubmit}
        />
      </ParticipantShell>
    );
  }

  return (
    <ParticipantShell className="mx-auto max-w-5xl px-4 py-6 sm:px-6 sm:py-10">
      {confirmed}
      <PageGuide title={t.guide.answer.title} steps={t.guide.answer.steps} />
      <AvailabilityAnswerForm
        eventTitle={event.title}
        organizerTimezone={event.organizerTimezone}
        displaySlots={displaySlots}
        displayName={displayName}
        onDisplayNameChange={setDisplayName}
        timezone={timezone}
        onTimezoneChange={setTimezone}
        answers={answers}
        onAnswersChange={setAnswers}
        submitting={submitting}
        error={error}
        submitLabel={answerId ? t.share.updateSubmit : t.share.submit}
        onSubmit={handleSubmit}
      />
    </ParticipantShell>
  );
}

/**
 * Invitee page column plus the brand footer.
 *
 * Every state of {@link SharePageClient} uses this so the footer is not
 * only on the success screen.
 */
function ParticipantShell({
  className,
  children,
}: {
  className: string;
  children: React.ReactNode;
}) {
  return (
    <div className={className}>
      {children}
      <ParticipantFooter />
    </div>
  );
}
