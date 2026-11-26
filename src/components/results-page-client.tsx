"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { InternalLink as Link } from "@/components/internal-link";
import { Check, Copy } from "lucide-react";
import { useI18n } from "@/lib/i18n/provider";
import { PageGuide } from "@/components/page-guide";
import { CandidateSlotsEditor } from "@/components/candidate-slots-editor";
import { ConfirmNextStep } from "@/components/confirm-next-step";
import { FixedAttendanceResults } from "@/components/fixed-attendance-results";
import { ConfirmedSchedule } from "@/components/confirmed-schedule";
import { ResultsOverview } from "@/components/results-overview";
import { OrganizerCopyLink } from "@/components/organizer-copy-link";
import { ZeroAnswerNudge } from "@/components/zero-answer-nudge";
import { TimezoneSelect } from "@/components/timezone-select";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { SlotAnswers } from "@/lib/availability";
import type { FixedBlock } from "@/lib/fixed-attendance";
import { absoluteEventUrl, formatSlotRange } from "@/lib/calendar";
import { confirmNext } from "@/lib/confirm-next";
import { eventPath } from "@/lib/i18n/paths";
import { analyticsRequestHeaders, trackShareClick } from "@/lib/analytics-client";
import { eventShareUrl } from "@/lib/share-links";
import { useWindowOrigin } from "@/lib/use-window-origin";
import {
  confirmedWindowSpan,
  detectTimezone,
  formatScore,
  getDisplaySlots,
  mergeConsecutiveBestSlots,
  overlapAttendanceLabel,
  type SlotOverlap,
} from "@/lib/slots";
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
 * Organizer results. The next step is confirming the best time, then telling people.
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
  const { t, locale, format: fmt } = useI18n();
  const [data, setData] = useState<ResultsData | null>(initialData);
  const [loading, setLoading] = useState(() => !initialData && Boolean(organizerKey));
  const [errorState, setErrorState] = useState<"unauthorized" | "not_found" | null>(
    () => (organizerKey ? null : "unauthorized"),
  );
  const [copied, setCopied] = useState(false);
  const [pendingSlot, setPendingSlot] = useState<string | null>(null);
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);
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
  }, [eventId, organizerKey, reloadToken]);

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

  const sharePath = eventPath(eventId, locale);
  const editPath = organizerKey
    ? `${eventPath(eventId, locale, "/edit")}?key=${encodeURIComponent(organizerKey)}`
    : null;
  const shareUrl = eventShareUrl(origin, sharePath, "copy");
  const eventUrl = absoluteEventUrl(origin, eventPath(eventId, locale));
  // Same windows the list uses, so the hero is not a second copy of row 1.
  const windows = data
    ? mergeConsecutiveBestSlots(data.bestSlots, data.event.slotDurationMinutes)
    : [];
  const recommended = windows[0] ?? null;
  const next = confirmNext({
    dateMode: data?.event.dateMode ?? "range",
    responseCount: data?.responseCount ?? 0,
    confirmedSlot: data?.event.confirmedSlot ?? null,
    bestSlotKey: recommended?.slotKey ?? null,
  });
  const recommendedAttendance = recommended
    ? overlapAttendanceLabel(recommended, {
        allYes: t.results.everyoneCanAttend,
        includingMaybe: t.results.everyoneMaybe,
      })
    : "";
  const allowMaybe = data?.event.allowMaybe !== false;
  const recommendedDetail = recommended
    ? `${
        allowMaybe
          ? fmt(t.results.slotCount, {
              count: formatScore(recommended.score),
              yes: recommended.yesCount,
              maybe: recommended.maybeCount,
            })
          : fmt(t.results.slotCountYes, {
              count: formatScore(recommended.score),
              yes: recommended.yesCount,
            })
      }${recommendedAttendance ? ` · ${recommendedAttendance}` : ""}`
    : "";
  const recommendedLabel =
    data && recommended
      ? formatSlotRange(
          recommended.slotKey,
          data.event.organizerTimezone,
          timezone,
          recommended.spanMinutes,
          locale,
        )
      : "";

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
      <div className="mx-auto max-w-5xl px-4 py-16 text-center text-slate-500">
        {t.results.loading}
      </div>
    );
  }

  if (errorState === "unauthorized") {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center text-slate-500">
        {t.results.unauthorized}
      </div>
    );
  }

  if (errorState === "not_found" || !data) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center text-slate-500">
        {t.results.notFound}
      </div>
    );
  }

  return (
    <div
      className={cn(
        "mx-auto min-w-0 max-w-5xl px-4 py-6 sm:px-6 sm:py-10",
        // Room for the confirm bar once the hero scrolls off the screen.
        next.kind === "confirm" && "pb-44 sm:pb-28",
      )}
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

      {data.event.dateMode !== "fixed" && data.event.confirmedSlot ? (
        <ConfirmedSchedule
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
      ) : null}
      {next.kind === "confirm" && recommended ? (
        <ConfirmNextStep
          slotKey={recommended.slotKey}
          label={recommendedLabel}
          detail={recommendedDetail}
          pendingSlot={pendingSlot}
          error={confirmError}
          showOtherTimes={windows.length > 1}
          onConfirm={(slotKey) => confirmSlot(slotKey)}
        />
      ) : null}
      {data.event.dateMode === "fixed" ? null : (
        <PageGuide title={t.guide.results.title} steps={t.guide.results.steps} />
      )}

      {editPath ? (
        <div className="mb-6 flex flex-col gap-2 sm:flex-row">
          <Link href={editPath} className="sm:flex-1">
            <Button variant="outline" className="w-full">
              {t.results.editSettings}
            </Button>
          </Link>
          {data.event.dateMode !== "fixed" ? (
            <a
              href="#candidates"
              className="inline-flex h-11 min-h-11 w-full items-center justify-center rounded-xl bg-slate-100 px-4 text-sm font-medium text-slate-900 hover:bg-slate-200 sm:flex-1 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
            >
              {t.results.jumpToCandidates}
            </a>
          ) : null}
        </div>
      ) : null}

      <div className={cn("mb-6 grid gap-4", data.responseCount > 0 && "sm:grid-cols-2")}>
        {/* Zero answers already copy the link from the green card. */}
        {data.responseCount > 0 ? (
          <div className="space-y-2">
            <Label>{t.results.shareLink}</Label>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-stretch">
              <Input readOnly value={shareUrl} />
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
        </div>
      </div>

      {organizerKey && data.event.dateMode !== "fixed" ? (
        <CandidateSlotsEditor
          eventId={eventId}
          organizerKey={organizerKey}
          organizerTimezone={data.event.organizerTimezone}
          viewerTimezone={timezone}
          dateMode={data.event.dateMode}
          legacyHourly={data.event.legacyHourly}
          windowStart={data.event.windowStart}
          windowEnd={data.event.windowEnd}
          slotDurationMinutes={data.event.slotDurationMinutes}
          confirmedSlot={data.event.confirmedSlot}
          displaySlots={displaySlots}
          overlaps={data.overlaps}
          onChanged={async () => {
            setReloadToken((token) => token + 1);
          }}
        />
      ) : null}

      {data.event.dateMode === "fixed" ? (
        <FixedAttendanceResults
          blocks={data.event.fixedBlocks}
          overlaps={data.overlaps}
          organizerTimezone={data.event.organizerTimezone}
          viewerTimezone={timezone}
        />
      ) : data.responseCount === 0 ? (
        <Card>
          <CardContent className="py-10 text-center text-slate-500">
            {t.results.noResponses}
          </CardContent>
        </Card>
      ) : (
        <ResultsOverview
          organizerTimezone={data.event.organizerTimezone}
          displaySlots={displaySlots}
          overlaps={data.overlaps}
          bestSlots={windows}
          hideLead={next.kind === "confirm"}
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
      )}

      {/* Below the answers. Share and edit stay the actions above. */}
      <OrganizerCopyLink eventId={eventId} className="mt-8 sm:w-auto sm:min-w-72" />
    </div>
  );
}
