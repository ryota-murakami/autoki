import type { SlotAnswers } from "@/lib/availability";

export const ANSWER_STORAGE_PREFIX = "autoki-answer:";

export type StoredAnswer = {
  id: string;
  displayName: string;
  answers: SlotAnswers;
};

/**
 * localStorage key for one event's answer in this browser.
 *
 * @param eventId - Public event id.
 * @returns `autoki-answer:<id>`.
 */
export function answerStorageKey(eventId: string): string {
  return `${ANSWER_STORAGE_PREFIX}${eventId}`;
}

/**
 * Load a previously submitted answer so the share page is not a blank form.
 *
 * @param eventId - Public event id.
 * @returns Stored id + answers, or null when missing / corrupt.
 */
export function readStoredAnswer(eventId: string): StoredAnswer | null {
  if (typeof window === "undefined") return null;

  try {
    const raw = window.localStorage.getItem(answerStorageKey(eventId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredAnswer>;
    if (!parsed.id || typeof parsed.displayName !== "string") {
      return null;
    }

    const answers =
      parsed.answers && typeof parsed.answers === "object" && !Array.isArray(parsed.answers)
        ? (parsed.answers as SlotAnswers)
        : {};

    return {
      id: parsed.id,
      displayName: parsed.displayName,
      answers,
    };
  } catch {
    return null;
  }
}

/**
 * Remember the server answer id after insert or update.
 *
 * Called from the share page so a refresh shows 「回答済み・変更する」.
 *
 * @param eventId - Public event id.
 * @param answer - Id, name, and current map.
 */
export function writeStoredAnswer(eventId: string, answer: StoredAnswer): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(answerStorageKey(eventId), JSON.stringify(answer));
}

/**
 * Drop a stored answer (tests or a 404 from the server).
 *
 * @param eventId - Public event id.
 */
export function clearStoredAnswer(eventId: string): void {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(answerStorageKey(eventId));
}
