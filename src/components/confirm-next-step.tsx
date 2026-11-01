"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useI18n } from "@/lib/i18n/provider";

const HERO_ID = "confirm-next";

type ConfirmNextStepProps = {
  slotKey: string;
  label: string;
  detail: string;
  pendingSlot: string | null;
  error: string | null;
  showOtherTimes: boolean;
  onConfirm: (slotKey: string) => void;
};

/**
 * Primary confirm action for the organizer, plus a bar once it scrolls away.
 *
 * {@link ResultsPageClient} renders this above the heatmap when
 * {@link confirmNext} is `confirm`. The bar stays off while this card is
 * on screen, so the first view is not two confirm buttons. Participants
 * never receive this component.
 *
 * @param slotKey - Best overlap to confirm.
 * @param label - Localized range for that slot.
 * @param detail - Score line already formatted for the locale.
 * @param pendingSlot - Slot key in flight, `""` while clearing, or null.
 * @param error - Confirm failure, or null.
 * @param showOtherTimes - Link to the rest of the best-times list.
 * @param onConfirm - Same handler as the per-row confirm buttons.
 * @example
 * ```tsx
 * <ConfirmNextStep slotKey="2026-10-28T18:00" label="10月28日 18:00" ... />
 * ```
 */
export function ConfirmNextStep({
  slotKey,
  label,
  detail,
  pendingSlot,
  error,
  showOtherTimes,
  onConfirm,
}: ConfirmNextStepProps) {
  const { t } = useI18n();
  const [heroVisible, setHeroVisible] = useState(true);
  const [editorVisible, setEditorVisible] = useState(false);
  const pending = pendingSlot === slotKey;
  const busy = pendingSlot !== null;

  useEffect(() => {
    const hero = document.getElementById(HERO_ID);
    const editor = document.getElementById("candidates");
    // The bar covers the bottom of the screen. Keep it off the hero and off
    // the candidate editor, whose add button sits in that same spot.
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.target === hero) setHeroVisible(entry.isIntersecting);
          if (entry.target === editor) setEditorVisible(entry.isIntersecting);
        }
      },
      { threshold: 0.35 },
    );
    if (hero) observer.observe(hero);
    if (editor) observer.observe(editor);
    return () => observer.disconnect();
  }, []);

  return (
    <>
      <Card
        id={HERO_ID}
        data-confirm-next
        className="mb-6 scroll-mt-20 border-emerald-400 bg-emerald-50 dark:border-emerald-700 dark:bg-emerald-950/40"
      >
        <CardHeader>
          <CardTitle>{t.calendar.nextTitle}</CardTitle>
          <p className="text-sm leading-6 text-slate-700 dark:text-slate-300">{t.calendar.nextHint}</p>
        </CardHeader>
        <CardContent className="space-y-3">
          {error ? <p className="text-sm text-red-600 dark:text-red-400">{error}</p> : null}
          <p className="break-words text-lg font-semibold text-slate-900 dark:text-slate-100" data-confirm-next-label>
            {label}
          </p>
          {detail ? <p className="text-sm text-slate-700 dark:text-slate-300">{detail}</p> : null}
          <Button
            type="button"
            size="lg"
            className="w-full"
            disabled={busy}
            data-confirm-slot={slotKey}
            data-confirm-primary
            onClick={() => onConfirm(slotKey)}
          >
            {pending ? t.calendar.confirming : t.calendar.confirm}
          </Button>
          {showOtherTimes ? (
            <a
              href="#best-slots"
              className="inline-flex min-h-11 w-full items-center justify-center text-sm font-medium text-emerald-800 underline-offset-2 hover:underline dark:text-emerald-200"
            >
              {t.calendar.otherTimes}
            </a>
          ) : null}
        </CardContent>
      </Card>
      {heroVisible || editorVisible ? null : (
        <div
          data-confirm-sticky
          className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-lg dark:border-slate-800 dark:bg-slate-950"
        >
          <div className="mx-auto flex max-w-5xl flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <p className="text-xs font-medium text-emerald-700 dark:text-emerald-300">
                {t.calendar.stickyLabel}
              </p>
              <p className="break-words text-sm font-semibold leading-snug text-slate-900 dark:text-slate-100">
                {label}
              </p>
            </div>
            <Button
              type="button"
              size="lg"
              className="w-full sm:w-auto"
              disabled={busy}
              data-confirm-slot={slotKey}
              onClick={() => onConfirm(slotKey)}
            >
              {pending ? t.calendar.confirming : t.calendar.confirm}
            </Button>
          </div>
        </div>
      )}
    </>
  );
}
