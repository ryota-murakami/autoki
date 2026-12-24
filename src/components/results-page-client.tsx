"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { InternalLink as Link } from "@/components/internal-link";
import { Check, Copy } from "lucide-react";
import { useI18n } from "@/lib/i18n/provider";
import { PageGuide } from "@/components/page-guide";
import { FixedAttendanceResults } from "@/components/fixed-attendance-results";
import { ConfirmedSchedule } from "@/components/confirmed-schedule";
import { RecommendationCard, ResultsOverview } from "@/components/results-overview";
import { OrganizerCopyLink } from "@/components/organizer-copy-link";
import { SlotWeekPager } from "@/components/slot-week-pager";
import { ZeroAnswerNudge } from "@/components/zero-answer-nudge";
import { TimezoneSelect } from "@/components/timezone-select";
import { Button, buttonVariants } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import type { SlotAnswers } from "@/lib/availability";
import type { FixedBlock } from "@/lib/fixed-attendance";
import { absoluteEventUrl } from "@/lib/calendar";
import { eventPath } from "@/lib/i18n/paths";
import { analyticsRequestHeaders, trackShareClick } from "@/lib/analytics-client";
import { eventShareUrl } from "@/lib/share-links";
import { useWindowOrigin } from "@/lib/use-window-origin";
import {
  confirmedWindowSpan,
  detectTimezone,
  getDisplaySlots,
  mergeConsecutiveBestSlots,
  type SlotOverlap,
} from "@/lib/slots";
import {
  buildSlotWeekPages,
  countOrganizerDays,
  shouldPageByWeek,
  visibleWeekSlots,
  weekIdForViewerDate,
} from "@/lib/slot-weeks";
import { cn } from "@/lib/utils";

type ResultsData = {
  event: {
    id: string;
    title: string;
    organizerTimezone: string;
    dateMode: string;
    legacyHourly: boolean;
    windowStart: number | null;
    windowEnd: number | null;
    slotKeys: string[];
    slotDurationMinutes: number;
    confirmedSlot: string | null;
    addedAtBySlot: Record<string, string>;
    fixedBlocks: FixedBlock[];
    /** False when the organizer turned たぶん off. Missing means it stays on. */
    allowMaybe?: boolean;
  };
  responseCount: number;
  responses: Array<{
    displayName: string;
    answers: SlotAnswers;
    createdAt: string;
  }>;
  overlaps: SlotOverlap[];
  bestSlots: SlotOverlap[];
};

/**
 * Organizer results. Recommended times and confirm live on one card.
 *
 * Timezone, heatmap, and the per-person table stay on the page. A missing
 * secret key never reaches this view, so participants do not see confirm.
 *
 * Pass `initialData` to paint loaded results without waiting for the fetch.
 * Tests use that. The page omits it.
 *
 * @example <ResultsPageClient eventId="abc" organizerKey="..." />
 */
export function ResultsPageClient({
  eventId,
  organizerKey,
  initialData = null,
}: {
  eventId: string;
  organizerKey: string | null;
  /** Loaded results. Omitted on the page, which fetches them. */
  initialData?: ResultsData | null;
}) {
  const { t, locale } = useI18n();
  const [data, setData] = useState<ResultsData | null>(initialData);
  const [loading, setLoading] = useState(() => !initialData && Boolean(organizerKey));
  const [errorState, setErrorState] = useState<"unauthorized" | "not_found" | null>(
    () => (organizerKey ? null : "unauthorized"),
  );
  const [copied, setCopied] = useState(false);
  const [pendingSlot, setPendingSlot] = useState<string | null>(null);
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const scrollConfirmedIntoView = useRef(false);
  const origin = useWindowOrigin();
  const [timezone, setTimezone] = useState(() => detectTimezone());

  useEffect(() => {
    if (!organizerKey) return;

    const key = organizerKey;
    let cancelled = false;

    async function loadResults() {
      try {
        const response = await fetch(
          `/api/events/${eventId}/results?key=${encodeURIComponent(key)}`,
          { headers: analyticsRequestHeaders() },
        );

        if (cancelled) return;

        if (response.status === 401 || response.status === 403) {
          setErrorState("unauthorized");
          return;
        }

        if (response.status === 404 || !response.ok) {
          setErrorState("not_found");
          return;
        }

        const payload = (await response.json()) as ResultsData;
        setErrorState(null);
        setData({
          ...payload,
          event: {
            ...payload.event,
            dateMode: payload.event.dateMode ?? "range",
            legacyHourly: payload.event.legacyHourly ?? false,
            windowStart: payload.event.windowStart ?? null,
            windowEnd: payload.event.windowEnd ?? null,
            addedAtBySlot: payload.event.addedAtBySlot ?? {},
            slotDurationMinutes: payload.event.slotDurationMinutes ?? 60,
            confirmedSlot: payload.event.confirmedSlot ?? null,
            fixedBlocks: payload.event.fixedBlocks ?? [],
          },
        });
      } catch {
        if (!cancelled) setErrorState("not_found");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void loadResults();
    return () => {
      cancelled = true;
    };
  }, [eventId, organizerKey]);

  useEffect(() => {
    // Loading a page that is already confirmed must not move the scroll.
    if (!scrollConfirmedIntoView.current) return;
    if (!data?.event.confirmedSlot) return;
    scrollConfirmedIntoView.current = false;
    const node = document.getElementById("confirmed-schedule");
    if (!(node instanceof HTMLElement)) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    node.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
    node.focus({ preventScroll: true });
  }, [data?.event.confirmedSlot]);

  const displaySlots = useMemo(() => {
    if (!data) return [];
    return getDisplaySlots(
      data.event.slotKeys,
      data.event.organizerTimezone,
      timezone,
    );
  }, [data, timezone]);
  // Paging follows organizer days, not viewer columns, so a 14-day event
  // does not gain a week control when the timezone spills one day.
  const pageByWeek = data ? shouldPageByWeek(countOrganizerDays(data.event.slotKeys)) : false;
  const weekPages = useMemo(
    () => (pageByWeek ? buildSlotWeekPages(displaySlots.map((slot) => slot.viewerDate)) : []),
    [pageByWeek, displaySlots],
  );
  const [weekId, setWeekId] = useState<string | null>(null);
  const week = visibleWeekSlots(displaySlots, weekPages, weekId);
  const showWeek = (slotKey: string) => {
    const match = displaySlots.find((slot) => slot.slotKey === slotKey);
    const next = match ? weekIdForViewerDate(weekPages, match.viewerDate) : null;
    if (next) setWeekId(next);
    document.querySelector("[data-slot-week-pager]")?.scrollIntoView({ block: "start" });
  };

  const sharePath = eventPath(eventId, locale);
  const editPath = organizerKey
    ? `${eventPath(eventId, locale, "/edit")}?key=${encodeURIComponent(organizerKey)}`
    : null;
  const shareUrl = eventShareUrl(origin, sharePath, "copy");
  const eventUrl = absoluteEventUrl(origin, eventPath(eventId, locale));
  // One list for the card and for the confirmed span. A second hero repeated row 1.
  const windows = data
    ? mergeConsecutiveBestSlots(data.bestSlots, data.event.slotDurationMinutes)
    : [];
  const confirmSlot = async (slotKey: string | null) => {
    if (!organizerKey) return;
    setPendingSlot(slotKey ?? "");
    setConfirmError(null);
    try {
      const response = await fetch(`/api/events/${eventId}/confirm`, {
        method: "POST",
        headers: analyticsRequestHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ key: organizerKey, slotKey }),
      });
      if (!response.ok) {
        setConfirmError(t.calendar.confirmFailed);
        return;
      }
      const body = (await response.json()) as { confirmedSlot: string | null };
      if (body.confirmedSlot) scrollConfirmedIntoView.current = true;
      setData((current) =>
        current
          ? {
              ...current,
              event: { ...current.event, confirmedSlot: body.confirmedSlot },
            }
          : current,
      );
    } catch {
      setConfirmError(t.calendar.confirmFailed);
    } finally {
      setPendingSlot(null);
    }
  };

  const copyShareLink = async () => {
    trackShareClick({
      eventId,
      placement: "results",
      channel: "copy",
      path: sharePath,
    });
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-16 text-center text-slate-500 dark:text-slate-400">
        {t.results.loading}
      </div>
    );
  }

  if (errorState === "unauthorized") {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center text-slate-500 dark:text-slate-400">
        {t.results.unauthorized}
      </div>
    );
  }

  if (errorState === "not_found" || !data) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center text-slate-500 dark:text-slate-400">
        {t.results.notFound}
      </div>
    );
  }

  return (
    <div
      className="mx-auto min-w-0 max-w-5xl px-4 py-6 sm:px-6 sm:py-10"
    >
      <div className="mb-6 flex flex-col gap-4 sm:mb-8 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-medium text-emerald-600">{data.event.title}</p>
          <h1 className="mt-2 text-2xl font-bold text-slate-900 sm:text-3xl dark:text-white">
            {t.results.title}
          </h1>
          <p className="mt-2 text-slate-600 dark:text-slate-400">
            {data.event.dateMode === "fixed"
              ? t.share.fixed.lead
              : data.event.allowMaybe === false
                ? t.results.subtitleYesOnly
                : t.results.subtitle}
          </p>
        </div>
        <div className="rounded-xl bg-slate-100 px-4 py-3 text-sm dark:bg-slate-900">
          {t.results.responses}:{" "}
          <span className="font-semibold text-slate-900 dark:text-white">
            {data.responseCount}
            {t.results.people}
          </span>
        </div>
      </div>

      {data.responseCount === 0 ? (
        <ZeroAnswerNudge
          path={sharePath}
          title={data.event.title}
          intent={data.event.dateMode === "fixed" ? "fixed" : "schedule"}
        />
      ) : null}

      {data.event.dateMode !== "fixed" &&
      (data.responseCount > 0 || data.event.confirmedSlot) ? (
        <RecommendationCard
          organizerTimezone={data.event.organizerTimezone}
          displaySlots={displaySlots}
          bestSlots={data.bestSlots}
          timezone={timezone}
          calendar={{ durationMinutes: data.event.slotDurationMinutes }}
          allowMaybe={data.event.allowMaybe !== false}
          onShowWeek={week.active ? showWeek : undefined}
          confirm={
            organizerKey
              ? {
                  confirmedSlot: data.event.confirmedSlot,
                  pendingSlot,
                  error: confirmError,
                  onConfirm: (slotKey) => confirmSlot(slotKey),
                }
              : undefined
          }
          afterRows={
            data.event.confirmedSlot ? (
              <ConfirmedSchedule
                embedded
                title={data.event.title}
                slotKey={data.event.confirmedSlot}
                organizerTimezone={data.event.organizerTimezone}
                viewerTimezone={timezone}
                durationMinutes={confirmedWindowSpan(
                  windows,
                  data.event.slotDurationMinutes,
                  data.event.confirmedSlot,
                )}
                eventId={eventId}
                eventUrl={eventUrl}
                clearDisabled={pendingSlot !== null}
                onClear={() => confirmSlot(null)}
                tellParticipants={organizerKey ? { path: sharePath } : undefined}
              />
            ) : null
          }
        />
      ) : null}
      {data.event.dateMode === "fixed" || data.event.confirmedSlot ? null : (
        <PageGuide title={t.guide.results.title} steps={t.guide.results.steps} />
      )}

      {editPath ? (
        <div className="mb-6">
          <Link
            href={editPath}
            className={cn(buttonVariants({ variant: "quiet", size: "inline" }), "w-fit")}
          >
            {t.results.editSettings}
          </Link>
        </div>
      ) : null}

      <div className={cn("mb-6 grid gap-4", data.responseCount > 0 && "sm:grid-cols-2")}>
        {/* Zero answers already copy the link from the green card. */}
        {data.responseCount > 0 ? (
          <div className="space-y-2">
            <Label>{t.results.shareLink}</Label>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-stretch">
              <p
                data-share-url=""
                className="min-h-11 min-w-0 flex-1 break-all rounded-xl border border-slate-200 bg-white px-4 py-3 font-mono text-xs leading-5 text-slate-800 sm:text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                {shareUrl}
              </p>
              <Button
                type="button"
                variant="secondary"
                className="w-full shrink-0 sm:w-auto"
                data-track="share_click"
                data-share-placement="results"
                data-share-channel="copy"
                onClick={copyShareLink}
              >
                {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                {copied ? t.results.copied : t.results.copy}
              </Button>
            </div>
          </div>
        ) : null}
        <div className="space-y-2">
          <Label htmlFor="results-timezone">{t.results.timezoneLabel}</Label>
          <TimezoneSelect
            id="results-timezone"
            value={timezone}
            extra={data.event.organizerTimezone}
            onChange={setTimezone}
          />
          <p data-timezone-auto-hint="" className="text-xs text-slate-500 dark:text-slate-400">
            {t.results.timezoneAutoHint}
          </p>
        </div>
      </div>

      {data.event.dateMode === "fixed" ? (
        <FixedAttendanceResults
          blocks={data.event.fixedBlocks}
          overlaps={data.overlaps}
          organizerTimezone={data.event.organizerTimezone}
          viewerTimezone={timezone}
          eventId={eventId}
          eventUrl={eventUrl}
          title={data.event.title}
        />
      ) : data.responseCount === 0 ? null : (
        <>
          {week.active ? (
            <SlotWeekPager
              pages={weekPages}
              activeId={week.active.id}
              locale={locale}
              labels={{
                prev: t.weeks.prev,
                next: t.weeks.next,
                jump: t.weeks.jump,
                position: t.weeks.position,
                hint: t.weeks.hint,
              }}
              onSelect={setWeekId}
            />
          ) : null}
        <ResultsOverview
          organizerTimezone={data.event.organizerTimezone}
          displaySlots={week.slots}
          overlaps={data.overlaps}
          bestSlots={data.bestSlots}
          omitRecommendations
          responses={data.responses}
          timezone={timezone}
          calendar={{
            durationMinutes: data.event.slotDurationMinutes,
          }}
          confirm={
            organizerKey
              ? {
                  confirmedSlot: data.event.confirmedSlot,
                  pendingSlot,
                  error: confirmError,
                  onConfirm: (slotKey) => confirmSlot(slotKey),
                }
              : undefined
          }
          addedAtBySlot={data.event.addedAtBySlot}
          allowMaybe={data.event.allowMaybe !== false}
        />
        </>
      )}

      {/* Below the answers. Share and edit stay the actions above. */}
      <OrganizerCopyLink eventId={eventId} className="mt-8 sm:w-auto sm:min-w-72" />
    </div>
  );
}
