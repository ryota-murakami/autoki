"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, Copy } from "lucide-react";
import { useI18n } from "@/lib/i18n/provider";
import { PageGuide } from "@/components/page-guide";
import { ResultsHeatmap } from "@/components/results-heatmap";
import { ResultsPersonTable } from "@/components/results-person-table";
import { TimezoneSelect } from "@/components/timezone-select";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { SlotAnswers } from "@/lib/availability";
import { eventPath } from "@/lib/i18n/paths";
import { useWindowOrigin } from "@/lib/use-window-origin";
import {
  bestTimeLabel,
  detectTimezone,
  formatScore,
  getDisplaySlots,
  type SlotOverlap,
} from "@/lib/slots";

type ResultsData = {
  event: {
    id: string;
    title: string;
    organizerTimezone: string;
    slotKeys: string[];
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
 * Organizer results: timezone switcher, days×times heatmap, per-person table.
 *
 * @example <ResultsPageClient eventId="abc" organizerKey="..." />
 */
export function ResultsPageClient({
  eventId,
  organizerKey,
}: {
  eventId: string;
  organizerKey: string | null;
}) {
  const { t, locale, format: fmt } = useI18n();
  const [data, setData] = useState<ResultsData | null>(null);
  const [loading, setLoading] = useState(() => Boolean(organizerKey));
  const [errorState, setErrorState] = useState<"unauthorized" | "not_found" | null>(
    () => (organizerKey ? null : "unauthorized"),
  );
  const [copied, setCopied] = useState(false);
  const origin = useWindowOrigin();
  const [timezone, setTimezone] = useState(() => detectTimezone());

  useEffect(() => {
    if (!organizerKey) return;

    const key = organizerKey;

    async function loadResults() {
      try {
        const response = await fetch(
          `/api/events/${eventId}/results?key=${encodeURIComponent(key)}`,
        );

        if (response.status === 401 || response.status === 403) {
          setErrorState("unauthorized");
          return;
        }

        if (response.status === 404) {
          setErrorState("not_found");
          return;
        }

        if (!response.ok) {
          setErrorState("not_found");
          return;
        }

        setData((await response.json()) as ResultsData);
      } catch {
        setErrorState("not_found");
      } finally {
        setLoading(false);
      }
    }

    loadResults();
  }, [eventId, organizerKey]);

  const displaySlots = useMemo(() => {
    if (!data) return [];
    return getDisplaySlots(
      data.event.slotKeys,
      data.event.organizerTimezone,
      timezone,
    );
  }, [data, timezone]);

  const sharePath = eventPath(eventId, locale);
  const shareUrl = origin ? `${origin}${sharePath}` : sharePath;

  const copyShareLink = async () => {
    await navigator.clipboard.writeText(shareUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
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
    <div className="mx-auto min-w-0 max-w-5xl px-4 py-6 sm:px-6 sm:py-10">
      <PageGuide title={t.guide.results.title} steps={t.guide.results.steps} />
      <div className="mb-6 flex flex-col gap-4 sm:mb-8 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-medium text-emerald-600">{data.event.title}</p>
          <h1 className="mt-2 text-2xl font-bold text-slate-900 sm:text-3xl dark:text-white">
            {t.results.title}
          </h1>
          <p className="mt-2 text-slate-600 dark:text-slate-400">{t.results.subtitle}</p>
        </div>
        <div className="rounded-xl bg-slate-100 px-4 py-3 text-sm dark:bg-slate-900">
          {t.results.responses}:{" "}
          <span className="font-semibold text-slate-900 dark:text-white">
            {data.responseCount}
            {t.results.people}
          </span>
        </div>
      </div>

      <div className="mb-6 grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label>{t.results.shareLink}</Label>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-stretch">
            <Input readOnly value={shareUrl} />
            <Button
              type="button"
              variant="secondary"
              className="w-full shrink-0 sm:w-auto"
              onClick={copyShareLink}
            >
              {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              {copied ? t.results.copied : t.results.copy}
            </Button>
          </div>
        </div>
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

      {data.responseCount === 0 ? (
        <Card>
          <CardContent className="py-10 text-center text-slate-500">
            {t.results.noResponses}
          </CardContent>
        </Card>
      ) : (
        <>
          <Card className="mb-6">
            <CardHeader>
              <CardTitle>{t.results.bestSlots}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {data.bestSlots.length === 0 ? (
                <p className="text-sm text-slate-500">{t.results.noResponses}</p>
              ) : (
                data.bestSlots.map((slot) => (
                  <div
                    key={slot.slotKey}
                    className={`flex flex-col gap-2 rounded-xl border p-4 sm:flex-row sm:items-center sm:justify-between ${
                      slot.everyoneCanAttend
                        ? "border-amber-300 bg-amber-50 dark:border-amber-800 dark:bg-amber-950/30"
                        : "border-emerald-200 bg-emerald-50 dark:border-emerald-900 dark:bg-emerald-950/30"
                    }`}
                  >
                    <div>
                      <p
                        className="font-semibold text-slate-900 dark:text-slate-100"
                        data-best-time-zone={timezone}
                      >
                        {/* Same viewer mapping as the heatmap, so the list cannot stay on the organizer zone. */}
                        {bestTimeLabel(
                          displaySlots,
                          slot.slotKey,
                          data.event.organizerTimezone,
                          timezone,
                        )}
                      </p>
                      <p className="mt-1 text-sm text-slate-700 dark:text-slate-300">
                        {fmt(t.results.slotCount, {
                          count: formatScore(slot.score),
                          yes: slot.yesCount,
                          maybe: slot.maybeCount,
                        })}
                        {slot.everyoneCanAttend ? ` · ${t.results.everyoneCanAttend}` : ""}
                      </p>
                    </div>
                    <p className="text-sm text-slate-600 dark:text-slate-300">
                      ○ {slot.yesNames.join(" · ") || "—"}
                      {slot.maybeNames.length > 0
                        ? ` · △ ${slot.maybeNames.join(" · ")}`
                        : ""}
                    </p>
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          <Card className="mb-6 min-w-0">
            <CardHeader>
              <CardTitle>{t.results.heatmap}</CardTitle>
              <CardDescription>{t.results.heatmapHint}</CardDescription>
            </CardHeader>
            <CardContent className="min-w-0">
              <ResultsHeatmap
                displaySlots={displaySlots}
                overlaps={data.overlaps}
                locale={locale}
                everyoneLabel={t.results.everyoneCanAttend}
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>{t.results.personTable}</CardTitle>
              <CardDescription>
                ○ {t.results.yesCount} · △ {t.results.maybeCount} · × {t.results.noCount}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <ResultsPersonTable
                people={data.responses}
                displaySlots={displaySlots}
                overlaps={data.overlaps}
                locale={locale}
              />
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
