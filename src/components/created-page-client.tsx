"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Check, Copy, ExternalLink } from "lucide-react";
import { useI18n } from "@/lib/i18n/provider";
import { createPath, eventPath } from "@/lib/i18n/paths";
import { eventShareUrl } from "@/lib/share-links";
import { useWindowOrigin } from "@/lib/use-window-origin";
import { EventShareActions } from "@/components/event-share-actions";
import { PageGuide } from "@/components/page-guide";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

/**
 * Post-create share screen at a durable URL so refresh keeps the links.
 *
 * @example <CreatedPageClient eventId="abc" organizerKey="..." />
 */
export function CreatedPageClient({
  eventId,
  organizerKey,
  notice,
}: {
  eventId: string;
  organizerKey: string | null;
  /** Set when a settings save dropped a confirmation the new grid no longer contains. */
  notice?: "confirmed-cleared" | null;
}) {
  const { t, locale } = useI18n();
  const origin = useWindowOrigin();
  const [title, setTitle] = useState("");
  const [copiedField, setCopiedField] = useState<"share" | "results" | null>(null);

  useEffect(() => {
    async function loadTitle() {
      try {
        const response = await fetch(`/api/events/${eventId}`);
        if (!response.ok) return;
        const data = (await response.json()) as { title?: string };
        if (data.title) setTitle(data.title);
      } catch {
        // Title is decorative; links still work without it.
      }
    }

    loadTitle();
  }, [eventId]);

  const sharePath = eventPath(eventId, locale);
  const resultsPath = organizerKey
    ? `${eventPath(eventId, locale, "/results")}?key=${organizerKey}`
    : null;
  const editPath = organizerKey
    ? `${eventPath(eventId, locale, "/edit")}?key=${encodeURIComponent(organizerKey)}`
    : null;
  const shareUrl = eventShareUrl(origin, sharePath, "copy");
  const resultsUrl = resultsPath ? `${origin}${resultsPath}` : null;

  const copyLink = async (value: string, field: "share" | "results") => {
    await navigator.clipboard.writeText(value);
    setCopiedField(field);
    setTimeout(() => setCopiedField(null), 2000);
  };

  return (
    <div className="mx-auto max-w-2xl px-4 py-6 sm:px-6 sm:py-10">
      <PageGuide title={t.guide.share.title} steps={t.guide.share.steps} />
      <Card>
        <CardHeader>
          <CardTitle>{t.create.success.title}</CardTitle>
          <CardDescription>{title || eventId}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          {notice === "confirmed-cleared" ? (
            <p className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-950 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-100">
              {t.create.edit.confirmedCleared}
            </p>
          ) : null}
          {editPath ? (
            <div className="space-y-2">
              <p className="text-sm leading-6 text-slate-600 dark:text-slate-300">
                {t.create.success.editCandidates}
              </p>
              <Link href={editPath} className="block">
                <Button className="w-full">{t.create.success.editSettings}</Button>
              </Link>
            </div>
          ) : null}
          <div className="space-y-2">
            <Label>{t.create.success.shareLabel}</Label>
            <p className="text-sm font-medium text-emerald-700 dark:text-emerald-300">
              {t.create.success.shareHint}
            </p>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-stretch">
              <Input readOnly value={shareUrl} />
              <Button
                type="button"
                variant="secondary"
                className="w-full shrink-0 sm:w-auto"
                onClick={() => copyLink(shareUrl, "share")}
              >
                {copiedField === "share" ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                {copiedField === "share" ? t.create.success.copied : t.create.success.copy}
              </Button>
            </div>
          </div>

          <EventShareActions path={sharePath} title={title} />

          {resultsPath ? (
            <div className="space-y-2">
              <Label>{t.create.success.resultsLabel}</Label>
              <p className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-100">
                {t.create.success.saveResultsWarning}
              </p>
              <div className="flex flex-col gap-2 sm:flex-row sm:items-stretch">
                <Input readOnly value={resultsUrl ?? ""} />
                <Button
                  type="button"
                  variant="secondary"
                  className="w-full shrink-0 sm:w-auto"
                  onClick={() => {
                    if (resultsUrl) copyLink(resultsUrl, "results");
                  }}
                >
                  {copiedField === "results" ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                  {copiedField === "results" ? t.create.success.copied : t.create.success.copy}
                </Button>
              </div>
            </div>
          ) : null}

          <div className="flex flex-col gap-3 sm:flex-row">
            <Link href={sharePath} className="flex-1">
              <Button variant="outline" className="w-full">
                <ExternalLink className="h-4 w-4" />
                {t.create.success.openShare}
              </Button>
            </Link>
            {resultsPath ? (
              <Link href={resultsPath} className="flex-1">
                <Button className="w-full">{t.create.success.openResults}</Button>
              </Link>
            ) : null}
          </div>

          <Link href={createPath(locale)} className="block">
            <Button variant="ghost" className="w-full">
              {t.create.success.createAnother}
            </Button>
          </Link>
        </CardContent>
      </Card>
    </div>
  );
}
