"use client";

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
 * Primary confirm action for the organizer.
 *
 * {@link ResultsPageClient} renders this above the heatmap when
 * {@link confirmNext} is `confirm`. Other rows keep their own confirm
 * buttons. A fixed bar repeated this same slot, so it is not rendered.
 * Participants never receive this component.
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
  const pending = pendingSlot === slotKey;
  const busy = pendingSlot !== null;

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
    </>
  );
}
