"use client";

import { useEffect, useState } from "react";
import { InternalLink as Link } from "@/components/internal-link";
import { Check, Copy } from "lucide-react";
import { useI18n } from "@/lib/i18n/provider";
import { eventPath } from "@/lib/i18n/paths";
import { KeepPhrases } from "@/components/keep-phrases";
import { trackShareClick } from "@/lib/analytics-client";
import { eventShareUrl } from "@/lib/share-links";
import { useWindowOrigin } from "@/lib/use-window-origin";
import { EventShareActions } from "@/components/event-share-actions";
import { OrganizerCopyLink } from "@/components/organizer-copy-link";
import { PageGuide } from "@/components/page-guide";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

/**
 * Post-create share screen at a durable URL so refresh keeps the links.
 *
 * @example <CreatedPageClient eventId="abc" organizerKey="..." />
 */
export function CreatedPageClient({
  eventId,
  organizerKey,
  notice,
  initialTitle = "",
  initialIntent = "schedule",
}: {
  eventId: string;
  organizerKey: string | null;
  /** `saved` after an edit. `confirmed-cleared` when that save also dropped a hold. */
  notice?: "confirmed-cleared" | "saved" | null;
  /** Server-rendered name so the raw id is never the heading. */
  initialTitle?: string;
  /** `fixed` uses the attendance invite. Schedule uses the free-time invite. */
  initialIntent?: "schedule" | "fixed";
}) {
  const { t, locale } = useI18n();
  const origin = useWindowOrigin();
  const [title, setTitle] = useState(initialTitle);
  const [intent, setIntent] = useState(initialIntent);
  const [titleStatus, setTitleStatus] = useState<"loading" | "ready">(
    initialTitle ? "ready" : "loading",
  );
  const [copiedField, setCopiedField] = useState<"share" | "results" | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function loadEvent() {
      try {
        const response = await fetch(`/api/events/${eventId}`);
        if (!response.ok) return;
        const data = (await response.json()) as { title?: string; dateMode?: string };
        if (cancelled) return;
        if (data.title) setTitle(data.title);
        // Attendance copy must not wait on a second paint after the title arrives.
        if (data.dateMode === "fixed") setIntent("fixed");
        else if (data.dateMode) setIntent("schedule");
      } catch {
        // Links still work. A server-rendered title stays on screen.
      } finally {
        if (!cancelled) setTitleStatus("ready");
      }
    }

    loadEvent();
    return () => {
      cancelled = true;
    };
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
  const savedNotice = notice === "saved" || notice === "confirmed-cleared";
  const resultsLinkClass = buttonVariants({
    variant: "outline",
    className:
      "w-full flex-1 border-2 border-emerald-600 bg-white font-semibold text-emerald-800 hover:bg-emerald-50 dark:bg-slate-950 dark:text-emerald-200",
  });

  const copyLink = async (value: string, field: "share" | "results") => {
    await navigator.clipboard.writeText(value);
    setCopiedField(field);
    setTimeout(() => setCopiedField(null), 2000);
  };

  return (
    <div className="mx-auto max-w-2xl px-4 py-6 sm:px-6 sm:py-10">
      {savedNotice ? null : (
        <PageGuide
          title={intent === "fixed" ? t.guide.shareFixed.title : t.guide.share.title}
          steps={intent === "fixed" ? t.guide.shareFixed.steps : t.guide.share.steps}
        />
      )}
      <Card>
        <CardHeader>
          <CardTitle>{savedNotice ? t.create.success.savedTitle : t.create.success.title}</CardTitle>
          <CardDescription>
            {title || (titleStatus === "loading" ? t.share.loading : t.create.success.title)}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          {notice === "saved" || notice === "confirmed-cleared" ? (
            <p
              role="status"
              className="rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm leading-6 text-emerald-950 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-50"
            >
              {t.create.success.saved}
            </p>
          ) : null}
          {notice === "confirmed-cleared" ? (
            <p className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-950 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-100">
              {t.create.edit.confirmedCleared}
            </p>
          ) : null}
          {savedNotice ? null : titleStatus === "loading" ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">{t.share.loading}</p>
          ) : (
            <EventShareActions
              path={sharePath}
              title={title}
              intent={intent}
              placement="created"
            />
          )}

          <div className="space-y-2">
            <Label>{t.create.success.shareLabel}</Label>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-stretch">
              <p
                data-share-url=""
                className="min-h-11 min-w-0 flex-1 break-all rounded-xl border border-slate-200 bg-white px-4 py-3 font-mono text-xs leading-5 text-slate-800 sm:text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                {shareUrl}
              </p>
              <Button
                type="button"
                className="w-full shrink-0 sm:w-auto"
                data-track="share_click"
                data-share-placement="created"
                data-share-channel="copy"
                onClick={() => {
                  trackShareClick({
                    eventId,
                    placement: "created",
                    channel: "copy",
                    path: sharePath,
                  });
                  void copyLink(shareUrl, "share");
                }}
              >
                {copiedField === "share" ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                {copiedField === "share" ? t.create.success.copied : t.create.success.copy}
              </Button>
            </div>
          </div>

          {resultsPath && !savedNotice ? (
            <div className="space-y-3 rounded-2xl border-2 border-amber-300 bg-amber-50 p-4 dark:border-amber-800 dark:bg-amber-950/40">
              <Label className="text-amber-950 dark:text-amber-100">{t.create.success.resultsLabel}</Label>
              <p className="text-sm leading-6 text-amber-950 dark:text-amber-100">
                <KeepPhrases text={t.create.success.saveResultsWarning} />
              </p>
              <div className="flex flex-col gap-2 sm:flex-row sm:items-stretch">
                <p
                  data-results-url=""
                  className="min-w-0 flex-1 break-all rounded-xl border border-slate-200 bg-white px-4 py-3 font-mono text-xs leading-5 text-slate-800 sm:text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                >{resultsUrl ?? ""}</p>
                <Button
                  type="button"
                  variant="secondary"
                  className="w-full shrink-0 sm:w-auto"
                  onClick={() => {
                    // This URL holds the organizer key. It is not the answer link.
                    if (resultsUrl) void copyLink(resultsUrl, "results");
                  }}
                >
                  {copiedField === "results" ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                  {copiedField === "results" ? t.create.success.copied : t.create.success.copy}
                </Button>
              </div>
              <Link href={resultsPath} className={resultsLinkClass}>
                {t.create.success.openResults}
              </Link>
            </div>
          ) : resultsPath ? (
            <Link href={resultsPath} className={resultsLinkClass}>
              {t.create.success.openResults}
            </Link>
          ) : null}

          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            {editPath ? (
              <Link
                href={editPath}
                className={cn(buttonVariants({ variant: "quiet", size: "inline" }))}
              >
                {t.create.success.editSettings}
              </Link>
            ) : null}
            <Link
              href={sharePath}
              className={cn(buttonVariants({ variant: "quiet", size: "inline" }))}
            >
              {t.create.success.openShare}
            </Link>
            {savedNotice ? null : <OrganizerCopyLink eventId={eventId} quiet />}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
