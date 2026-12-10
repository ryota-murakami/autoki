"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useI18n } from "@/lib/i18n/provider";
import { analyticsRequestHeaders, trackAnswerStepOnce, trackClientEvent } from "@/lib/analytics-client";
import { AvailabilityAnswerForm } from "@/components/availability-answer-form";
import { FixedAttendanceForm } from "@/components/fixed-attendance-form";
import { BestSlotCalendarList } from "@/components/best-slot-calendar-list";
import { ConfirmedSchedule } from "@/components/confirmed-schedule";
import { InternalLink } from "@/components/internal-link";
import { PageGuide } from "@/components/page-guide";
import {
  confirmedParticipantLead,
  ParticipantCreateCta,
  ParticipantFooter,
  ParticipantSavedScreen,
} from "@/components/participant-prompts";
import { absoluteEventUrl } from "@/lib/calendar";
import { formatLocalizedDate } from "@/lib/dates";
import { CalendarAddActions } from "@/components/calendar-add-actions";
import { fixedClockLabel } from "@/lib/fixed-attendance";
import { eventPath, homePath } from "@/lib/i18n/paths";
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
  presentAnswers,
  type SlotAnswers,
} from "@/lib/availability";
import type { FixedBlock } from "@/lib/fixed-attendance";
import { useWindowOrigin } from "@/lib/use-window-origin";
import {
  detectTimezone,
  getDisplaySlots,
  type PublicBestSlot,
} from "@/lib/slots";
import { countOrganizerDays, shouldPageByWeek, shouldSummarizeUntouched } from "@/lib/slot-weeks";

type EventData = {
  id: string;
  title: string;
  organizerTimezone: string;
  dateMode: string;
  fixedBlocks: FixedBlock[];
  slotKeys: string[];
  slotDurationMinutes: number;
  confirmedSlot: string | null;
  /** False when the organizer turned たぶん off. Missing means it stays on. */
  allowMaybe?: boolean;
};

/**
 * Availability picker for invitees, with yes / maybe / no and localStorage.
 *
 * A stored answer id shows 「回答済み・変更する」 instead of a blank form.
 *
 * `answersNote` is the server-rendered tally. Null adds no line.
 *
 * @example <SharePageClient eventId="abc" />
 */
export function SharePageClient({
  eventId,
  answersNote,
}: {
  eventId: string;
  /** Floored answer total. Rendered as passed so this file adds no branch. */
  answersNote?: ReactNode;
}) {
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
  const [untouchedSlotKeys, setUntouchedSlotKeys] = useState<string[]>([]);
  // Null until highlights return. The banner then uses one slot.
  const [confirmedSpan, setConfirmedSpan] = useState<number | null>(null);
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
        const allowMaybe = data.dateMode === "fixed" || data.allowMaybe !== false;
        setEvent({
          ...data,
          dateMode: data.dateMode ?? "range",
          fixedBlocks: data.fixedBlocks ?? [],
          slotDurationMinutes: data.slotDurationMinutes ?? 60,
          confirmedSlot: data.confirmedSlot ?? null,
          allowMaybe,
        });
        // The public event payload has no merged length. Highlights does.
        if (data.confirmedSlot) {
          try {
            const highlights = await fetch(`/api/events/${eventId}/highlights`);
            if (highlights.ok) {
              const extra = (await highlights.json()) as { confirmedSpanMinutes?: number };
              if (typeof extra.confirmedSpanMinutes === "number") {
                setConfirmedSpan(extra.confirmedSpanMinutes);
              }
            }
          } catch {
            // The banner falls back to a single slot.
          }
        }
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
        // A saved たぶん becomes 未回答 on screen when the switch is off.
        setAnswers(presentAnswers(payload.answers ?? stored.answers, allowMaybe));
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

  useEffect(() => {
    if (!submitted) return;
    // The grid is often scrolled. The thank-you and the create link are at the top.
    window.scrollTo(0, 0);
  }, [submitted]);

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
          confirmedSpanMinutes?: number;
          bestSlots: PublicBestSlot[];
          untouchedSlotKeys?: string[];
        };
        if (cancelled) return;
        if (typeof payload.confirmedSpanMinutes === "number") {
          setConfirmedSpan(payload.confirmedSpanMinutes);
        }
        setBestSlots(payload.bestSlots ?? []);
        setUntouchedSlotKeys(payload.untouchedSlotKeys ?? []);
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
  // Fourteen organizer days stay one grid even if the viewer timezone adds a column.
  const organizerDays = event ? countOrganizerDays(event.slotKeys) : 0;
  const pageByWeek = shouldPageByWeek(organizerDays);

  const trackNewAnswerStep = (
    type: "answer_slot_pick" | "answer_name_input" | "answer_submit_invalid",
    metadata?: Record<string, unknown>,
  ) => {
    // Edits already have an answer. The funnel is the first submission.
    if (hasStoredAnswer) return;
    trackAnswerStepOnce(type, eventId, metadata);
  };

  const changeName = (value: string) => {
    setDisplayName(value);
    if (value.trim()) trackNewAnswerStep("answer_name_input");
  };

  const changeAnswers = (next: SlotAnswers) => {
    setAnswers(next);
    // 不可 counts. The first tap is yes, and a no-only grid is still a choice.
    if (countChosenAnswers(next) > 0) trackNewAnswerStep("answer_slot_pick");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!displayName.trim()) {
      setError(t.share.errors.nameRequired);
      trackNewAnswerStep("answer_submit_invalid", { reason: "name_required" });
      return;
    }

    const fixed = event?.dateMode === "fixed";
    const allowMaybe = event?.allowMaybe !== false;
    if (fixed) {
      const missing = (event?.fixedBlocks ?? []).some((block) => {
        const state = answers[block.slotKey];
        return state !== "yes" && state !== "no" && state !== "maybe";
      });
      if (missing || countChosenAnswers(answers) === 0) {
        setError(t.share.fixed.needChoice);
        trackNewAnswerStep("answer_submit_invalid", { reason: "need_choice" });
        return;
      }
    } else if (countAnsweredSlots(answers) === 0) {
      setError(t.share.errors.slotsRequired);
      trackNewAnswerStep("answer_submit_invalid", { reason: "slots_required" });
      return;
    }

    if (!event) return;

    setSubmitting(true);

    try {
      // Grey cells are stored as 未回答, not omitted (omission still means 不可 on old rows).
      // A leftover たぶん is cleared before submit when the switch is off.
      const submittedAnswers = markUntouchedAsUnanswered(
        presentAnswers(answers, allowMaybe),
        event.slotKeys,
      );
      const response = await fetch(`/api/events/${eventId}/availability`, {
        method: "POST",
        headers: analyticsRequestHeaders({ "Content-Type": "application/json" }),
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
        else if (data.error === "maybe_disabled") setError(t.share.errors.maybeDisabled);
        else if (data.error === "rate_limited") setError(t.share.errors.rateLimited);
        else setError(t.share.errors.generic);
        // Rate limits and network-shaped failures are not a validation step.
        if (
          data.error === "name_required" ||
          data.error === "name_too_long" ||
          data.error === "slots_required"
        ) {
          trackNewAnswerStep("answer_submit_invalid", { reason: data.error });
        }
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
        {answersNote}
        {t.share.loading}
      </ParticipantShell>
    );
  }

  if (notFound || !event) {
    return (
      <ParticipantShell className="mx-auto max-w-4xl px-4 py-16 text-center text-slate-500">
        <p>{t.share.notFound}</p>
        <InternalLink href={homePath(locale)} className="mt-4 inline-flex text-emerald-700 hover:underline">
          {t.nav.home}
        </InternalLink>
      </ParticipantShell>
    );
  }

  const eventUrl = absoluteEventUrl(origin, eventPath(event.id, locale));
  const publicPath = eventPath(event.id, locale);
  const showingSaved = (submitted || hasStoredAnswer) && !editing;
  const lead = confirmedParticipantLead({
    confirmed: Boolean(event.confirmedSlot),
    justSaved: showingSaved && submitted,
  });
  const confirmed = event.confirmedSlot ? (
    <ConfirmedSchedule
      title={event.title}
      slotKey={event.confirmedSlot}
      organizerTimezone={event.organizerTimezone}
      viewerTimezone={timezone}
      durationMinutes={confirmedSpan ?? event.slotDurationMinutes}
      eventId={event.id}
      eventUrl={eventUrl}
    />
  ) : null;
  const confirmedCreate = lead.showReturnCta ? (
    <div data-confirmed-create>
      <ParticipantCreateCta eventPath={publicPath} className="mb-6" />
    </div>
  ) : null;

  const ownAttendance =
    event.dateMode === "fixed" ? (
      <ul data-own-attendance className="space-y-2">
        {event.fixedBlocks.map((block) => {
          const clocks = fixedClockLabel(block, event.organizerTimezone, timezone);
          const state = answers[block.slotKey];
          const label =
            state === "yes"
              ? t.share.fixed.yes
              : state === "no"
                ? t.share.fixed.no
                : state === "maybe"
                  ? t.share.fixed.maybe
                  : t.share.unanswered;
          return (
            <li
              key={block.slotKey}
              className="rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-700"
            >
              <p className="text-sm text-slate-600 dark:text-slate-300">
                {formatLocalizedDate(block.date, locale)}
              </p>
              <p className="font-semibold text-slate-900 dark:text-white">{clocks.organizerRange}</p>
              <p className="text-emerald-700 dark:text-emerald-300">{label}</p>
              <div className="mt-2">
                <CalendarAddActions
                  eventId={event.id}
                  eventUrl={eventUrl}
                  title={event.title}
                  slotKey={block.slotKey}
                  organizerTimezone={event.organizerTimezone}
                  viewerTimezone={timezone}
                  durationMinutes={Math.max(0, block.endMinutes - block.startMinutes)}
                  prominent
                />
              </div>
            </li>
          );
        })}
      </ul>
    ) : null;

  // Answered participants are the people most likely to host the next poll.
  // Fixed attendance stays the same width as the form. A wider saved card jumped on phones.
  if ((submitted || hasStoredAnswer) && !editing) {
    const answeredWidth = event.dateMode === "fixed" ? "max-w-lg" : "max-w-2xl";
    return (
      <ParticipantShell className={`mx-auto w-full ${answeredWidth} px-4 py-6 sm:px-6 sm:py-10`}>
        {answersNote}
        {confirmed}
        {confirmedCreate}
        <ParticipantSavedScreen
          justSaved={submitted}
          eventTitle={event.title}
          displayName={displayName}
          eventPath={publicPath}
          now={new Date()}
          hideReturnCta={lead.hideSavedReturnCta}
          leading={ownAttendance}
          onEdit={() => {
            setSubmitted(false);
            setEditing(true);
          }}
        >
          {event.dateMode === "fixed" || event.confirmedSlot ? null : (
            <BestSlotCalendarList
              slots={bestSlots}
              organizerTimezone={event.organizerTimezone}
              viewerTimezone={timezone}
              durationMinutes={event.slotDurationMinutes}
              allowMaybe={event.allowMaybe !== false}
              awaitingConfirm
              untouchedSlotKeys={untouchedSlotKeys}
              summarizeUntouched={shouldSummarizeUntouched(organizerDays, untouchedSlotKeys.length)}
            />
          )}
        </ParticipantSavedScreen>
      </ParticipantShell>
    );
  }

  if (event.dateMode === "fixed") {
    return (
      <ParticipantShell className="mx-auto w-full max-w-lg px-4 py-6 sm:px-6 sm:py-10">
        {answersNote}
        <FixedAttendanceForm
          eventTitle={event.title}
          blocks={event.fixedBlocks}
          organizerTimezone={event.organizerTimezone}
          viewerTimezone={timezone}
          onViewerTimezoneChange={setTimezone}
          displayName={displayName}
          onDisplayNameChange={changeName}
          answers={answers}
          onAnswersChange={changeAnswers}
          submitting={submitting}
          error={error}
          onSubmit={handleSubmit}
        />
      </ParticipantShell>
    );
  }

  const answerGuide = (
    <PageGuide
      title={event.allowMaybe === false ? t.guide.answerNoMaybe.title : t.guide.answer.title}
      steps={event.allowMaybe === false ? t.guide.answerNoMaybe.steps : t.guide.answer.steps}
    />
  );

  return (
    <ParticipantShell className="mx-auto max-w-5xl px-4 py-6 sm:px-6 sm:py-10">
      {confirmed}
      {confirmedCreate}
      {/* On a phone, week controls plus this guide hide the first clock under the submit bar. */}
      {pageByWeek ? <div className="hidden sm:block">{answerGuide}</div> : answerGuide}
      {answersNote}
      <AvailabilityAnswerForm
        eventTitle={event.title}
        organizerTimezone={event.organizerTimezone}
        displaySlots={displaySlots}
        displayName={displayName}
        onDisplayNameChange={changeName}
        timezone={timezone}
        onTimezoneChange={setTimezone}
        answers={answers}
        onAnswersChange={changeAnswers}
        submitting={submitting}
        error={error}
        submitLabel={answerId ? t.share.updateSubmit : t.share.submit}
        allowMaybe={event.allowMaybe !== false}
        durationMinutes={event.slotDurationMinutes}
        pageByWeek={pageByWeek}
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
