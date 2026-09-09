"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, Copy } from "lucide-react";
import { useI18n } from "@/lib/i18n/provider";
import { PageViewTracker } from "@/components/page-view-tracker";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { heatmapClass } from "@/lib/slots";

type SlotOverlap = {
  slotKey: string;
  count: number;
  names: string[];
  organizerLabel: string;
};

type ResultsData = {
  event: {
    id: string;
    title: string;
    organizerTimezone: string;
  };
  responseCount: number;
  overlaps: SlotOverlap[];
  bestSlots: SlotOverlap[];
};

/** Organizer results heatmap and best-slot highlights. @example <ResultsPageClient eventId="abc" organizerKey="..." /> */
export function ResultsPageClient({
  eventId,
  organizerKey,
}: {
  eventId: string;
  organizerKey: string | null;
}) {
  const { t, format: fmt } = useI18n();
  const [data, setData] = useState<ResultsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorState, setErrorState] = useState<"unauthorized" | "not_found" | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!organizerKey) {
      setErrorState("unauthorized");
      setLoading(false);
      return;
    }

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

  const maxCount = useMemo(
    () => Math.max(0, ...(data?.overlaps.map((slot) => slot.count) ?? [0])),
    [data],
  );

  const shareUrl =
    typeof window !== "undefined" ? `${window.location.origin}/e/${eventId}` : `/e/${eventId}`;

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
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
      <PageViewTracker path={`/e/${eventId}/results`} metadata={{ eventId }} />

      <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-medium text-emerald-600">{data.event.title}</p>
          <h1 className="mt-2 text-3xl font-bold text-slate-900 dark:text-white">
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

      <div className="mb-6 space-y-2">
        <Label>{t.results.shareLink}</Label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Input readOnly value={shareUrl} />
          <Button type="button" variant="secondary" onClick={copyShareLink}>
            {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
            {copied ? t.results.copied : t.results.copy}
          </Button>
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
                    className="flex flex-col gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-4 sm:flex-row sm:items-center sm:justify-between dark:border-emerald-900 dark:bg-emerald-950/30"
                  >
                    <div>
                      <p className="font-semibold text-emerald-900 dark:text-emerald-100">
                        {slot.organizerLabel}
                      </p>
                      <p className="mt-1 text-sm text-emerald-800 dark:text-emerald-200">
                        {fmt(t.results.slotCount, { count: slot.count })}
                      </p>
                    </div>
                    <p className="text-sm text-emerald-700 dark:text-emerald-300">
                      {slot.names.join(" · ")}
                    </p>
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>{t.results.heatmap}</CardTitle>
              <CardDescription>{data.event.organizerTimezone}</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <div className="grid min-w-[720px] grid-cols-4 gap-2 sm:grid-cols-6 md:grid-cols-8">
                  {data.overlaps.map((slot) => (
                    <div
                      key={slot.slotKey}
                      title={slot.names.length > 0 ? slot.names.join(", ") : undefined}
                      className={`rounded-lg px-2 py-3 text-center text-xs font-medium ${heatmapClass(slot.count, maxCount)}`}
                    >
                      <div>{slot.organizerLabel.split(" ")[1]}</div>
                      <div className="mt-1 text-[10px] opacity-80">
                        {slot.organizerLabel.split(" ")[0]}
                      </div>
                      <div className="mt-1 font-bold">{slot.count}</div>
                    </div>
                  ))}
                </div>
              </div>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
