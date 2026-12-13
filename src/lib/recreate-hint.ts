import { CREATED_EVENTS_LIMIT, type CreatedEventRecord } from "@/lib/created-events";
import { EVENT_TITLE_MAX } from "@/lib/event-draft";
import type { Locale } from "@/lib/i18n/messages";
import { eventPath } from "@/lib/i18n/paths";
import { isPublicId } from "@/lib/public-id";

/** How long a create on this device still counts as "just made". */
export const RECREATE_WINDOW_MS = 60 * 60 * 1000;

/**
 * localStorage key for organizer secrets of events this browser created.
 *
 * Separate from `autoki-created-events`. The public history is
 * copied into share-safe links, so a secret must not live in that JSON.
 * Only the edit link on this device reads this map.
 */
export const ORGANIZER_KEYS_STORAGE_KEY = "autoki-organizer-keys";

/** sessionStorage key for the event id whose recreate hint was closed. */
export const RECREATE_HINT_DISMISS_KEY = "autoki-recreate-hint-dismiss";

/** The recent-event list reloads when the hour-old notice is closed. */
export const RECREATE_HINT_CHANGE_EVENT = "autoki-recreate-hint";

/** A stored blob larger than this is ignored. Ten keys fit in a few kilobytes. */
const MAX_STORED_JSON = 20_000;

/** Organizer keys longer than this are not stored. Matches the compare cap. */
const KEY_MAX = 256;

/** `localStorage` or `sessionStorage` surface. Tests pass a fake. */
export type RecreateStorage = Pick<Storage, "getItem" | "setItem">;

type OrganizerKeyRow = { id: string; key: string };

/**
 * Title text used to decide that two events have the same name.
 *
 * {@link recreateMatchByTitle} calls this. Newlines and control characters
 * are folded the same way the on-device history stores a title, so a paste
 * with a trailing line break still matches the event that was just saved.
 *
 * @param title - Raw title from the form or from storage.
 * @returns Trimmed title, capped at {@link EVENT_TITLE_MAX}. Empty when nothing remains.
 * @example
 * ```ts
 * normalizeEventTitle("  予備審査\n");
 * ```
 */
export function normalizeEventTitle(title: string): string {
  return title
    .replace(/[\r\n]+/g, " ")
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .trim()
    .slice(0, EVENT_TITLE_MAX);
}

/**
 * Whether `createdAt` is still inside the hour after it was saved.
 *
 * The create form calls this through {@link newestRecreateEvent}. A clock
 * that is ahead of the stored instant, or a value that is not a time, is
 * outside the window so a bad row cannot keep the hint up forever.
 *
 * @param createdAt - ISO instant from {@link CreatedEventRecord.createdAt}.
 * @param now - Clock for this check. Tests pass a fixed instant.
 * @returns True when the age is from 0 through {@link RECREATE_WINDOW_MS} inclusive.
 * @example
 * ```ts
 * isWithinRecreateWindow("2026-12-12T10:00:00.000Z", new Date("2026-12-12T11:00:00.000Z"));
 * ```
 */
export function isWithinRecreateWindow(createdAt: string, now: Date): boolean {
  const at = Date.parse(createdAt);
  if (Number.isNaN(at)) return false;
  const age = now.getTime() - at;
  return age >= 0 && age <= RECREATE_WINDOW_MS;
}

/**
 * The newest event this device made inside the last hour.
 *
 * {@link RecreateHint} calls this. Several rows in the hour collapse to one
 * notice. An empty list, or rows older than the window, returns null so a
 * first visit stays the blank form.
 *
 * @param records - Device history. Order does not matter.
 * @param now - Clock for {@link isWithinRecreateWindow}.
 * @returns The newest row in the window, or null.
 * @example
 * ```ts
 * newestRecreateEvent(records, new Date());
 * ```
 */
export function newestRecreateEvent(
  records: readonly CreatedEventRecord[],
  now: Date,
): CreatedEventRecord | null {
  let best: CreatedEventRecord | null = null;
  for (const record of records) {
    if (!isWithinRecreateWindow(record.createdAt, now)) continue;
    if (!isNewer(record, best)) continue;
    best = record;
  }
  return best;
}

/**
 * The newest in-window event whose title matches what the form would save.
 *
 * {@link CreateEventForm} calls this before `POST /api/events`. A different
 * title, a blank title, or a match older than an hour returns null and the
 * create continues. The same title twice in the hour keeps the newer id.
 *
 * @param records - Device history.
 * @param title - Title on the create form, before it is saved.
 * @param now - Clock for {@link isWithinRecreateWindow}.
 * @returns The event to offer to edit, or null when create should proceed.
 * @example
 * ```ts
 * recreateMatchByTitle(records, "予備審査", new Date());
 * ```
 */
export function recreateMatchByTitle(
  records: readonly CreatedEventRecord[],
  title: string,
  now: Date,
): CreatedEventRecord | null {
  const wanted = normalizeEventTitle(title);
  if (!wanted) return null;
  let best: CreatedEventRecord | null = null;
  for (const record of records) {
    if (!isWithinRecreateWindow(record.createdAt, now)) continue;
    if (normalizeEventTitle(record.title) !== wanted) continue;
    if (!isNewer(record, best)) continue;
    best = record;
  }
  return best;
}

/**
 * The event the create-page notice should name, if the visitor has not closed it.
 *
 * {@link RecreateHint} calls this. Closing the notice hides that event for
 * the rest of the tab. An older event in the same hour does not take its
 * place, so the close button stays closed.
 *
 * @param records - Device history.
 * @param now - Clock for {@link newestRecreateEvent}.
 * @param dismissedId - Event id from {@link readDismissedRecreateId}, or null.
 * @returns The row to show, or null when the notice should be absent.
 * @example
 * ```ts
 * recreateHintEvent(records, new Date(), null);
 * ```
 */
export function recreateHintEvent(
  records: readonly CreatedEventRecord[],
  now: Date,
  dismissedId: string | null,
): CreatedEventRecord | null {
  const event = newestRecreateEvent(records, now);
  if (!event) return null;
  if (dismissedId === event.id) return null;
  return event;
}

/**
 * Edit-page href for an event this device created.
 *
 * The hint and the confirm dialog call this. The path is the same
 * `/e/:id/edit` the created page already uses. A usable organizer key is
 * added as `?key=`. A missing or unsafe key still returns the path, so the
 * button can open the edit screen the current way.
 *
 * @param locale - UI language. Korean stays under `/ko`.
 * @param eventId - Public event id.
 * @param organizerKey - Secret from {@link readOrganizerKey}, or null.
 * @returns The edit path, or null when `eventId` is not a public id.
 * @example
 * ```ts
 * recreateEditHref("ja", "evt1", "secret");
 * ```
 */
export function recreateEditHref(
  locale: Locale,
  eventId: string,
  organizerKey: string | null | undefined,
): string | null {
  if (!isPublicId(eventId)) return null;
  const path = eventPath(eventId, locale, "/edit");
  const row = organizerKey ? readKeyRow({ id: eventId, key: organizerKey }) : null;
  if (!row) return path;
  return `${path}?key=${encodeURIComponent(row.key)}`;
}

/**
 * Remember the organizer secret for an event this device just created.
 *
 * The create form calls this next to `rememberCreatedEvent`
 * after `POST /api/events`. The secret is not written into the public
 * history. A bad id or a bad key leaves the map unchanged.
 *
 * @param id - Public event id.
 * @param key - `organizerKey` from the create response.
 * @param storage - Defaults to `localStorage`. Pass null when there is no browser.
 * @returns Nothing. The map is capped at {@link CREATED_EVENTS_LIMIT}.
 * @example
 * ```ts
 * rememberOrganizerKey("evt1", "secret");
 * ```
 */
export function rememberOrganizerKey(
  id: string,
  key: string,
  storage?: RecreateStorage | null,
): void {
  const target = storageOrBrowser(storage, "local");
  if (!target) return;
  const row = readKeyRow({ id, key });
  if (!row) return;
  const existing = parseOrganizerKeys(safeGet(target, ORGANIZER_KEYS_STORAGE_KEY));
  const next = [row, ...existing.filter((item) => item.id !== row.id)].slice(
    0,
    CREATED_EVENTS_LIMIT,
  );
  try {
    target.setItem(ORGANIZER_KEYS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Private mode still created the event. The edit link is optional.
  }
}

/**
 * Organizer secrets stored on this device, keyed by public event id.
 *
 * {@link RecreateHint} calls this when it builds the edit link. A missing,
 * huge, or broken value is an empty map.
 *
 * @param storage - Defaults to `localStorage`. Pass null when there is no browser.
 * @returns Id to secret. Unknown ids are absent.
 * @example
 * ```ts
 * readOrganizerKeys();
 * ```
 */
export function readOrganizerKeys(storage?: RecreateStorage | null): Record<string, string> {
  const target = storageOrBrowser(storage, "local");
  if (!target) return {};
  const out: Record<string, string> = {};
  for (const row of parseOrganizerKeys(safeGet(target, ORGANIZER_KEYS_STORAGE_KEY))) {
    out[row.id] = row.key;
  }
  return out;
}

/**
 * One organizer secret, if this device still has it.
 *
 * The create form calls this when the same-title confirm opens.
 *
 * @param id - Public event id.
 * @param storage - Defaults to `localStorage`.
 * @returns The secret, or null.
 * @example
 * ```ts
 * readOrganizerKey("evt1");
 * ```
 */
export function readOrganizerKey(id: string, storage?: RecreateStorage | null): string | null {
  return readOrganizerKeys(storage)[id] ?? null;
}

/**
 * Remember that this tab closed the recreate notice for one event.
 *
 * {@link RecreateHint} calls this from the close button. The id is
 * sessionStorage, so a new tab can show the notice again inside the hour.
 * A value that is not a public id is ignored.
 *
 * @param id - Event id the notice was showing.
 * @param storage - Defaults to `sessionStorage`.
 * @returns Nothing.
 * @example
 * ```ts
 * dismissRecreateHint("evt1");
 * ```
 */
export function dismissRecreateHint(id: string, storage?: RecreateStorage | null): void {
  const target = storageOrBrowser(storage, "session");
  if (!target) return;
  if (!isPublicId(id)) return;
  try {
    target.setItem(RECREATE_HINT_DISMISS_KEY, id);
  } catch {
    // The button still hides the notice in memory for this render.
  }
}

/**
 * Event id whose recreate notice was closed in this tab.
 *
 * {@link RecreateHint} calls this on mount. A missing or unsafe value is null,
 * so the notice shows when the hour is still open.
 *
 * @param storage - Defaults to `sessionStorage`.
 * @returns A public id, or null.
 * @example
 * ```ts
 * readDismissedRecreateId();
 * ```
 */
export function readDismissedRecreateId(storage?: RecreateStorage | null): string | null {
  const target = storageOrBrowser(storage, "session");
  if (!target) return null;
  const raw = safeGet(target, RECREATE_HINT_DISMISS_KEY);
  if (!raw || !isPublicId(raw)) return null;
  return raw;
}

function isNewer(record: CreatedEventRecord, best: CreatedEventRecord | null): boolean {
  if (!best) return true;
  return Date.parse(record.createdAt) > Date.parse(best.createdAt);
}

function storageOrBrowser(
  storage: RecreateStorage | null | undefined,
  kind: "local" | "session",
): RecreateStorage | null {
  if (storage === null) return null;
  if (storage !== undefined) return storage;
  return browserStorage(kind);
}

function browserStorage(kind: "local" | "session"): RecreateStorage | null {
  if (typeof window === "undefined") return null;
  try {
    return kind === "local" ? window.localStorage : window.sessionStorage;
  } catch {
    return null;
  }
}

function safeGet(storage: RecreateStorage, key: string): string | null {
  try {
    return storage.getItem(key);
  } catch {
    return null;
  }
}

function parseOrganizerKeys(raw: string | null): OrganizerKeyRow[] {
  if (!raw || raw.length > MAX_STORED_JSON) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw) as unknown;
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];
  const rows: OrganizerKeyRow[] = [];
  const seen = new Set<string>();
  for (const item of parsed) {
    const row = readKeyRow(item);
    if (!row || seen.has(row.id)) continue;
    seen.add(row.id);
    rows.push(row);
  }
  return rows;
}

function readKeyRow(value: unknown): OrganizerKeyRow | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const item = value as Record<string, unknown>;
  if (typeof item.id !== "string" || !isPublicId(item.id)) return null;
  if (typeof item.key !== "string") return null;
  if (item.key.length === 0 || item.key.length > KEY_MAX) return null;
  if (/[\s\u0000-\u001f\u007f]/.test(item.key)) return null;
  return { id: item.id, key: item.key };
}
