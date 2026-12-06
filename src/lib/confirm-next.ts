import { formatMessage } from "@/lib/i18n/messages";

export type ConfirmNext =
  | { kind: "collect" }
  | { kind: "confirm"; slotKey: string }
  | { kind: "share"; slotKey: string };

/**
 * Decide the organizer's next step on the results page.
 *
 * Fixed attendance has no slot to confirm. A confirmed slot moves the page
 * to telling participants. Answers with a positive overlap ask for a
 * confirmation. Nobody answered, or every score is zero, stays on
 * collecting replies. The results page keeps confirm on the recommendation
 * card instead of rendering a second hero from this value.
 *
 * @param dateMode - Event mode. `"fixed"` never confirms a poll slot.
 * @param responseCount - Stored answers, including a later edit.
 * @param confirmedSlot - Organizer's current choice, or null.
 * @param bestSlotKey - Highest-scoring slot, or null when nothing scored.
 * @returns The single next step. Confirm and share never apply together.
 * @example
 * ```ts
 * confirmNext({ dateMode: "range", responseCount: 3, confirmedSlot: null, bestSlotKey: "2026-10-28T18:00" });
 * ```
 */
export function confirmNext(input: {
  dateMode: string;
  responseCount: number;
  confirmedSlot: string | null;
  bestSlotKey: string | null;
}): ConfirmNext {
  // Fixed attendance is a yes/no list, not a slot the organizer confirms.
  if (input.dateMode === "fixed") return { kind: "collect" };
  if (input.confirmedSlot) return { kind: "share", slotKey: input.confirmedSlot };
  // A zero score is filtered out before this key is chosen.
  if (input.responseCount > 0 && input.bestSlotKey) {
    return { kind: "confirm", slotKey: input.bestSlotKey };
  }
  return { kind: "collect" };
}

/**
 * Paste-ready note that the date is set.
 *
 * {@link ConfirmedSchedule} puts this in the share box after the organizer
 * confirms. The message names the time and the public link. It does not
 * say that an email was sent.
 *
 * @param title - Event name. Blank uses the plain template.
 * @param whenLabel - Localized range already formatted for the viewer.
 * @param url - Public event URL, including the short confirm mark.
 * @param withTitle - Template with `{title}`, `{when}`, and `{url}`.
 * @param plain - Template used when the title is blank.
 * @returns The message, with placeholders replaced.
 * @example
 * ```ts
 * confirmedInvite({ title: "定例", whenLabel: "10月28日 18:00", url: "https://autoki.app/e/abc", withTitle: "「{title}」は {when}。\n{url}", plain: "{when}\n{url}" });
 * ```
 */
export function confirmedInvite(input: {
  title: string;
  whenLabel: string;
  url: string;
  withTitle: string;
  plain: string;
}): string {
  const title = input.title.trim();
  return formatMessage(title ? input.withTitle : input.plain, {
    title,
    when: input.whenLabel,
    url: input.url,
  });
}
