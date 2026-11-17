"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { EventShareActions } from "@/components/event-share-actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { trackShareClick } from "@/lib/analytics-client";
import { useI18n } from "@/lib/i18n/provider";
import { answerSharePath, eventIdFromEventPath, eventShareUrl } from "@/lib/share-links";
import { useWindowOrigin } from "@/lib/use-window-origin";

/**
 * Asks the organizer to send the answer link while nobody has replied.
 *
 * {@link ResultsPageClient} renders this under the title when the event
 * has zero availability answers, and removes it after the first answer.
 * Copy, LINE, X, and the device sheet reuse {@link EventShareActions} and
 * {@link eventShareUrl}, so the results `key` never leaves with the link.
 *
 * @param path - Locale event path. A results URL with `key` is reduced to `/e/<id>`.
 * @param title - Event name, used in the invite sentence.
 * @param intent - `fixed` asks for attendance. Schedule asks for free times.
 * @returns The nudge, or nothing once the parent stops rendering it.
 * @example
 * ```tsx
 * <ZeroAnswerNudge path="/e/abc" title="定例" intent="schedule" />
 * ```
 */
export function ZeroAnswerNudge({
  path,
  title,
  intent = "schedule",
}: {
  path: string;
  title: string;
  intent?: "schedule" | "fixed";
}) {
  const { t } = useI18n();
  const origin = useWindowOrigin();
  const [copied, setCopied] = useState(false);
  const answerPath = answerSharePath(path);
  const shareUrl = eventShareUrl(origin, answerPath, "copy");

  const copyShareLink = async () => {
    trackShareClick({
      eventId: eventIdFromEventPath(answerPath),
      placement: "results",
      channel: "copy",
      path: answerPath,
    });
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <section
      data-zero-answer-nudge
      className="mb-6 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 sm:p-5 dark:border-emerald-900 dark:bg-emerald-950/40"
    >
      <p className="text-sm font-semibold leading-6 text-emerald-950 sm:text-base dark:text-emerald-50">
        {t.results.noAnswersNudge}
      </p>
      <div className="mt-4 space-y-4">
        <div className="space-y-2">
          <Label>{t.results.shareLink}</Label>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-stretch">
            <Input readOnly value={shareUrl} />
            <Button
              type="button"
              className="w-full shrink-0 sm:w-auto"
              data-track="share_click"
              data-share-placement="results"
              data-share-channel="copy"
              onClick={() => {
                void copyShareLink();
              }}
            >
              {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              {copied ? t.results.copied : t.results.copy}
            </Button>
          </div>
        </div>
        <EventShareActions path={path} title={title} intent={intent} placement="results" />
      </div>
    </section>
  );
}
