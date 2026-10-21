"use client";

import { useEffect, useMemo, useState } from "react";
import { useI18n } from "@/lib/i18n/provider";
import { trackClientEvent } from "@/lib/analytics-client";
import { AvailabilityAnswerForm } from "@/components/availability-answer-form";
import { PageGuide } from "@/components/page-guide";
import { ParticipantCreateCta, ParticipantFooter } from "@/components/participant-prompts";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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
  const { t } = useI18n();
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

  // Answered participants are the people most likely to host the next poll.
  if ((submitted || hasStoredAnswer) && !editing) {
    return (
      <ParticipantShell className="mx-auto max-w-2xl px-4 py-6 sm:px-6 sm:py-10">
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
        <ParticipantCreateCta />
      </ParticipantShell>
    );
  }

  return (
    <ParticipantShell className="mx-auto max-w-5xl px-4 py-6 sm:px-6 sm:py-10">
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
