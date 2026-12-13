import { formatLocalizedDate } from "@/lib/dates";
import { EVENT_TITLE_MAX } from "@/lib/event-draft";
import type { Locale } from "@/lib/i18n/messages";
import { createPath } from "@/lib/i18n/paths";
import { createSeedFromPublicEvent } from "@/lib/create-prefill";
import { isPublicId } from "@/lib/public-id";
import { calendarDateInTimeZone, isCalendarDay } from "@/lib/slots";

/** localStorage key for events this browser created. Not synced, and not the organizer secret. */
export const CREATED_EVENTS_STORAGE_KEY = "autoki-created-events";

/** How many creates this device remembers. Older rows fall off the end. */
export const CREATED_EVENTS_LIMIT = 10;

/** How many of those rows `/create` offers before the form. */
export const RECENT_COPY_VISIBLE = 3;

/**
 * Analytics `placement` for a click on {@link CreateRecentCopy}.
 *
 * Distinct from `organizer_copy`, which is the button on the created and
 * results screens. The click does not add a `utm_medium`.
 */
export const CREATE_RECENT_COPY_PLACEMENT = "create_recent_copy" as const;

/** One event this device created. The organizer secret is never part of this shape. */
export type CreatedEventRecord = {
  id: string;
  title: string;
  /** ISO-8601 instant when this device saved the row. */
  createdAt: string;
};

/** `localStorage` surface {@link rememberCreatedEvent} needs. Tests pass a fake. */
export type CreatedEventStorage = Pick<Storage, "getItem" | "setItem">;

/** A stored blob larger than this is ignored. Ten titles fit in a few kilobytes. */
const MAX_STORED_JSON = 20_000;

/**
 * Read events this browser has created, newest first.
 *
 * {@link CreateRecentCopy} calls this on mount. A missing, huge, or broken
 * value is an empty history so the create form stays as it is for a first visit.
 *
 * @param storage - Defaults to `localStorage`. Pass null when there is no browser.
 * @returns At most {@link CREATED_EVENTS_LIMIT} rows. Extra fields such as an organizer key are dropped.
 * @example
 * ```ts
 * readCreatedEvents();
 * ```
 */
export function readCreatedEvents(storage?: CreatedEventStorage | null): CreatedEventRecord[] {
  const target = storage === undefined ? browserStorage() : storage;
  if (!target) return [];
  return parseCreatedEvents(safeGet(target));
}

/**
 * Remember a create that just succeeded on this device.
 *
 * {@link CreateEventForm} calls this after `POST /api/events` returns an id.
 * The organizer secret is not a field: only the public id, the title, and
 * the time are written. A bad id or a blank title leaves the history unchanged.
 * The same id again moves to the front instead of appearing twice.
 *
 * @param event - Public id and title from the create that just saved. `createdAt` defaults to now.
 * @param storage - Defaults to `localStorage`.
 * @returns The rows now stored, newest first.
 * @example
 * ```ts
 * rememberCreatedEvent({ id: "abc", title: "定例" });
 * ```
 */
export function rememberCreatedEvent(
  event: { id: string; title: string; createdAt?: string | Date },
  storage?: CreatedEventStorage | null,
): CreatedEventRecord[] {
  const target = storage === undefined ? browserStorage() : storage;
  if (!target) return [];

  const existing = parseCreatedEvents(safeGet(target));
  const createdAt =
    event.createdAt instanceof Date
      ? event.createdAt.toISOString()
      : typeof event.createdAt === "string"
        ? event.createdAt
        : new Date().toISOString();
  const nextRecord = readRecord({ id: event.id, title: event.title, createdAt });
  // A secret-shaped id or an empty title is not a row someone can tap.
  if (!nextRecord) return existing;

  const without = existing.filter((item) => item.id !== nextRecord.id);
  // Cap by created time, so a backdated write cannot push out a newer row.
  const next = [nextRecord, ...without]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, CREATED_EVENTS_LIMIT);
  try {
    target.setItem(CREATED_EVENTS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Private mode and a full disk still created the event. History is optional.
    return existing;
  }
  return next;
}

/**
 * Turn stored JSON into rows.
 *
 * {@link readCreatedEvents} calls this. Unknown fields are not copied, so a
 * value that once held an organizer key cannot leak into a link or a request.
 *
 * @param raw - The storage string, or null when the key is absent.
 * @returns Newest first, capped at {@link CREATED_EVENTS_LIMIT}.
 * @example
 * ```ts
 * parseCreatedEvents("[{\"id\":\"abc\",\"title\":\"定例\",\"createdAt\":\"2026-11-26T12:00:00.000Z\"}]");
 * ```
 */
export function parseCreatedEvents(raw: string | null): CreatedEventRecord[] {
  if (!raw || raw.length > MAX_STORED_JSON) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw) as unknown;
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];

  const byId = new Map<string, CreatedEventRecord>();
  for (const item of parsed) {
    const record = readRecord(item);
    if (!record) continue;
    const previous = byId.get(record.id);
    // Keep the newer stamp when the same id was written twice.
    if (previous && previous.createdAt >= record.createdAt) continue;
    byId.set(record.id, record);
  }

  return [...byId.values()]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, CREATED_EVENTS_LIMIT);
}

/**
 * Rows `/create` should list.
 *
 * {@link CreateRecentCopy} and {@link resolveRecentCopyEvents} call this.
 * `from` means the form is already copying an event, so the list stays hidden.
 * Ids missing from `availableIds` were deleted or failed to load and are skipped.
 * `records` are newest first. The first {@link RECENT_COPY_VISIBLE} that are available are returned.
 *
 * @param input.from - Public id from `?from=`, or null on a blank visit.
 * @param input.records - Device history, newest first.
 * @param input.availableIds - Ids whose public event payload could be copied.
 * @param input.limit - Defaults to {@link RECENT_COPY_VISIBLE}.
 * @param input.excludeId - Event the hour-old notice already names. Skipped so the same title is not listed twice. A later row fills the slot.
 * @returns The rows to render, or an empty list when the block should be absent.
 * @example
 * ```ts
 * recentCopyEntries({ from: null, records, availableIds: new Set(["abc"]) });
 * ```
 */
export function recentCopyEntries(input: {
  from: string | null;
  records: readonly CreatedEventRecord[];
  availableIds: ReadonlySet<string>;
  limit?: number;
  excludeId?: string | null;
}): CreatedEventRecord[] {
  // Already copying one event. A second list would sit on a filled form.
  if (input.from) return [];
  const limit = input.limit ?? RECENT_COPY_VISIBLE;
  const visible: CreatedEventRecord[] = [];
  for (const record of input.records) {
    if (visible.length >= limit) break;
    // The notice above the form already names this event.
    if (input.excludeId && record.id === input.excludeId) continue;
    // Deleted and failed reads are simply not in the set.
    if (!input.availableIds.has(record.id)) continue;
    visible.push(record);
  }
  return visible;
}

/**
 * Create-form href that copies one public event.
 *
 * {@link CreateRecentCopy} renders this. It is the same `?from=` prefill as
 * {@link organizerCopyHref} without that button's `utm_medium`, so the click
 * is counted only as {@link CREATE_RECENT_COPY_PLACEMENT}. The organizer
 * secret is not accepted.
 *
 * @param locale - UI language. Korean stays under `/ko`.
 * @param eventId - Public event id.
 * @returns `/create?from=`, or null when the id is not a public id.
 * @example
 * ```ts
 * recentCopyHref("ja", "abc");
 * ```
 */
export function recentCopyHref(locale: Locale, eventId: string): string | null {
  if (!isPublicId(eventId)) return null;
  return `${createPath(locale)}?from=${eventId}`;
}

/**
 * Calendar day label for a stored create time.
 *
 * {@link CreateRecentCopy} shows this next to the title. The day follows
 * `timeZone` when a test passes one, and the device zone otherwise, so a
 * late-night create does not show the previous UTC date.
 *
 * @param createdAt - ISO instant from {@link CreatedEventRecord.createdAt}.
 * @param locale - UI language for the weekday.
 * @param timeZone - IANA zone. Omit to use the device zone.
 * @returns A localized day, or `""` when `createdAt` is not a time.
 * @example
 * ```ts
 * formatCreatedEventDate("2026-11-26T03:00:00.000Z", "ja", "Asia/Tokyo");
 * ```
 */
export function formatCreatedEventDate(
  createdAt: string,
  locale: Locale,
  timeZone?: string,
): string {
  const instant = new Date(createdAt);
  if (Number.isNaN(instant.getTime())) return "";
  const zone = timeZone?.trim() ? timeZone : deviceTimeZone();
  const day = calendarDateInTimeZone(zone, instant);
  // calendarDateInTimeZone always returns a real yyyy-MM-dd, including the UTC fallback.
  /* v8 ignore next */
  if (!isCalendarDay(day)) return "";
  return formatLocalizedDate(day, locale);
}

/**
 * Keep history rows whose public event can still be copied.
 *
 * {@link CreateRecentCopy} calls this before it renders. A 404, a network
 * error, or a body {@link createSeedFromPublicEvent} refuses is skipped.
 * Later rows fill the list until {@link RECENT_COPY_VISIBLE} succeed.
 * The request is `GET /api/events/:id` with no organizer key.
 *
 * @param records - Device history, newest first.
 * @param options.locale - Language passed to {@link createSeedFromPublicEvent}.
 * @param options.limit - How many open events to keep.
 * @param options.excludeId - Event the hour-old notice already names. Not counted toward the limit.
 * @param options.fetchImpl - Replaces `fetch` in tests.
 * @param options.signal - Aborts the batch when the create page moves on.
 * @returns The rows safe to show. An aborted read keeps successes from earlier batches only.
 * @example
 * ```ts
 * await resolveRecentCopyEvents(records, { locale: "ja" });
 * ```
 */
export async function resolveRecentCopyEvents(
  records: readonly CreatedEventRecord[],
  options: {
    locale: Locale;
    limit?: number;
    excludeId?: string | null;
    fetchImpl?: typeof fetch;
    signal?: AbortSignal;
  },
): Promise<CreatedEventRecord[]> {
  const limit = options.limit ?? RECENT_COPY_VISIBLE;
  const fetchImpl = options.fetchImpl ?? fetch;
  const availableIds = new Set<string>();

  for (let index = 0; index < records.length && availableIds.size < limit; index += limit) {
    if (options.signal?.aborted) break;
    const batch = records.slice(index, index + limit);
    let checks: (CreatedEventRecord | null)[];
    try {
      checks = await Promise.all(
        batch.map((record) =>
          copyRecordIfOpen(record, options.locale, fetchImpl, options.signal),
        ),
      );
    } catch (error) {
      // A replaced page aborted the batch. Do not treat that as "deleted".
      // copyRecordIfOpen only rethrows AbortError, so the throw is not reached.
      /* v8 ignore next 3 */
      if (isAbortError(error)) break;
      throw error;
    }
    for (const record of checks) {
      if (!record) continue;
      // The notice already names this event. Keep fetching until the list is full.
      if (options.excludeId && record.id === options.excludeId) continue;
      availableIds.add(record.id);
    }
  }

  return recentCopyEntries({
    from: null,
    records,
    availableIds,
    limit,
    excludeId: options.excludeId,
  });
}

async function copyRecordIfOpen(
  record: CreatedEventRecord,
  locale: Locale,
  fetchImpl: typeof fetch,
  signal: AbortSignal | undefined,
): Promise<CreatedEventRecord | null> {
  // A value that is not a public id never becomes a request.
  if (!isPublicId(record.id)) return null;
  try {
    const response = await fetchImpl(`/api/events/${encodeURIComponent(record.id)}`, { signal });
    if (!response.ok) return null;
    const body: unknown = await response.json();
    // The same gate `?from=` uses. An unusable payload would leave the form blank.
    if (!createSeedFromPublicEvent(body, locale)) return null;
    return record;
  } catch (error) {
    if (isAbortError(error)) throw error;
    return null;
  }
}

function readRecord(value: unknown): CreatedEventRecord | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const item = value as Record<string, unknown>;
  if (typeof item.id !== "string" || !isPublicId(item.id)) return null;
  if (typeof item.title !== "string") return null;
  const title = cleanTitle(item.title);
  if (!title) return null;
  if (typeof item.createdAt !== "string" || item.createdAt.length > 40) return null;
  const parsed = Date.parse(item.createdAt);
  if (Number.isNaN(parsed)) return null;
  return {
    id: item.id,
    title,
    createdAt: new Date(parsed).toISOString(),
  };
}

function cleanTitle(title: string): string {
  return title
    .replace(/[\r\n]+/g, " ")
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .trim()
    .slice(0, EVENT_TITLE_MAX);
}

function browserStorage(): CreatedEventStorage | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function safeGet(storage: CreatedEventStorage): string | null {
  try {
    return storage.getItem(CREATED_EVENTS_STORAGE_KEY);
  } catch {
    return null;
  }
}

function deviceTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
}

function isAbortError(error: unknown): boolean {
  return error instanceof Error && error.name === "AbortError";
}
