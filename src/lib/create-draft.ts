import { EVENT_TITLE_MAX } from "@/lib/event-draft";
import { MAX_FIXED_BLOCKS, readFixedBlocks } from "@/lib/fixed-attendance";
import { isSelectableTimeZone, type CreatePrefill } from "@/lib/create-prefill";
import {
  isCalendarDay,
  isSlotDuration,
  parseSpecificDatetimes,
  type DateMode,
} from "@/lib/slots";

/** localStorage key for the unfinished create form. Not synced, and not an organizer secret. */
export const CREATE_DRAFT_STORAGE_KEY = "autoki-create-draft";

/** Drafts older than this are ignored. Seven days matches a return visit the next week. */
export const CREATE_DRAFT_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

/** Stored JSON larger than this is ignored. One form fits in a few kilobytes. */
const MAX_STORED_JSON = 20_000;

const DRAFT_VERSION = 1;

const DATE_MODES: readonly DateMode[] = ["range", "specific", "datetimes", "fixed"];

/** `localStorage` surface the draft helpers need. Tests pass a fake. */
export type CreateDraftStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

/** One attendance block as the create form edits it. */
export type CreateDraftFixedBlock = {
  date: string;
  startMinutes: number;
  endMinutes: number;
};

/**
 * Create-form fields saved on this device.
 *
 * The organizer key, the idempotency key, and any other secret are not
 * part of this shape. {@link writeCreateDraft} writes only these fields.
 */
export type CreateDraftFields = {
  title: string;
  intent: "schedule" | "fixed";
  dateMode: DateMode;
  rangeStart: string | null;
  rangeEnd: string | null;
  excludedDays: string[];
  specificDays: string[];
  specificDatetimes: string[];
  newDate: string | null;
  newTimeMinutes: number;
  timeStartMinutes: number;
  timeEndMinutes: number;
  slotDurationMinutes: number;
  timezone: string;
  timezoneForcedOpen: boolean;
  allowMaybe: boolean;
  fixedBlocks: CreateDraftFixedBlock[];
};

type StoredCreateDraft = CreateDraftFields & {
  v: number;
  savedAt: string;
};

/**
 * Whether the create URL already named the form's starting values.
 *
 * {@link CreateEventForm} calls this before it restores a draft.
 * `?template=`, `?from=`, `?title=`, `?tz=`, and `?with=` are the
 * values {@link parseCreatePrefill} reads. `?internal=1` is not one of them.
 *
 * @param prefill - Result of {@link parseCreatePrefill}.
 * @returns True when the URL should win over a saved draft.
 * @example
 * ```ts
 * hasExplicitCreatePrefill(parseCreatePrefill("template=bonenkai"));
 * ```
 */
export function hasExplicitCreatePrefill(prefill: CreatePrefill): boolean {
  return Boolean(
    prefill.timezone || prefill.withTimezone || prefill.title || prefill.template || prefill.from,
  );
}

/**
 * Whether the form has left the blank defaults.
 *
 * {@link writeCreateDraft} calls this so an untouched visit does not
 * store a draft. A title, a date change, or any other field that
 * differs from `blank` counts.
 *
 * @param fields - Current form values.
 * @param blank - Defaults for this visit, after the browser zone is known.
 * @returns True when there is something to restore later.
 * @example
 * ```ts
 * createDraftIsMeaningful(fields, blank);
 * ```
 */
export function createDraftIsMeaningful(fields: CreateDraftFields, blank: CreateDraftFields): boolean {
  return serializeComparable(fields) !== serializeComparable(blank);
}

/**
 * Read a draft saved on this device, if it is still inside the seven-day window.
 *
 * {@link CreateEventForm} calls this after mount on a blank `/create` visit.
 * A missing, huge, broken, or expired value is null so the form stays blank.
 * An expired value is removed. Extra fields such as an organizer key are dropped.
 *
 * @param now - Clock for the seven-day window. Defaults to the current time.
 * @param storage - Defaults to `localStorage`. Pass null when there is no browser.
 * @returns The form fields, or null when nothing safe can be restored.
 * @example
 * ```ts
 * readCreateDraft();
 * ```
 */
export function readCreateDraft(
  now: Date = new Date(),
  storage?: CreateDraftStorage | null,
): CreateDraftFields | null {
  const target = storage === undefined ? browserStorage() : storage;
  if (!target) return null;
  const parsed = parseCreateDraft(safeGet(target), now);
  if (parsed) return parsed;
  // Broken or expired JSON should not sit in storage and fail again.
  const raw = safeGet(target);
  if (raw) safeRemove(target);
  return null;
}

/**
 * Save the unfinished create form on this device.
 *
 * {@link CreateEventForm} calls this after the visitor changes a field.
 * A blank form clears any previous draft. Secrets are not accepted:
 * only {@link CreateDraftFields} is written.
 *
 * @param fields - Current form values.
 * @param blank - Defaults used to decide whether the form is still empty.
 * @param now - Stamp written as `savedAt`. Defaults to the current time.
 * @param storage - Defaults to `localStorage`.
 * @returns The fields now stored, or null when the draft was cleared or storage failed.
 * @example
 * ```ts
 * writeCreateDraft(fields, blank);
 * ```
 */
export function writeCreateDraft(
  fields: CreateDraftFields,
  blank: CreateDraftFields,
  now: Date = new Date(),
  storage?: CreateDraftStorage | null,
): CreateDraftFields | null {
  const target = storage === undefined ? browserStorage() : storage;
  if (!target) return null;
  const cleaned = readFields(fields);
  if (!cleaned || !createDraftIsMeaningful(cleaned, blank)) {
    safeRemove(target);
    return null;
  }
  const stored: StoredCreateDraft = {
    v: DRAFT_VERSION,
    savedAt: now.toISOString(),
    ...cleaned,
  };
  try {
    target.setItem(CREATE_DRAFT_STORAGE_KEY, JSON.stringify(stored));
  } catch {
    // Private mode and a full disk still leave the form usable.
    return null;
  }
  return cleaned;
}

/**
 * Drop the unfinished create form from this device.
 *
 * {@link CreateEventForm} calls this after a successful create and when
 * the visitor chooses to start over. A missing key or blocked storage
 * leaves the page as it is.
 *
 * @param storage - Defaults to `localStorage`. Pass null when there is no browser.
 * @example
 * ```ts
 * clearCreateDraft();
 * ```
 */
export function clearCreateDraft(storage?: CreateDraftStorage | null): void {
  const target = storage === undefined ? browserStorage() : storage;
  if (!target) return;
  safeRemove(target);
}

/**
 * Turn stored JSON into form fields.
 *
 * {@link readCreateDraft} calls this. Unknown fields are not copied, so a
 * value that once held an organizer key cannot leak into the form.
 *
 * @param raw - The storage string, or null when the key is absent.
 * @param now - Clock for the seven-day window.
 * @returns The fields, or null when the value cannot be restored.
 * @example
 * ```ts
 * parseCreateDraft(raw, new Date());
 * ```
 */
export function parseCreateDraft(raw: string | null, now: Date = new Date()): CreateDraftFields | null {
  if (!raw || raw.length > MAX_STORED_JSON) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
  const item = parsed as Record<string, unknown>;
  if (item.v !== DRAFT_VERSION) return null;
  if (typeof item.savedAt !== "string" || item.savedAt.length > 40) return null;
  const savedAt = Date.parse(item.savedAt);
  if (Number.isNaN(savedAt)) return null;
  const age = now.getTime() - savedAt;
  // A clock that jumped backward still restores. Older than seven days does not.
  if (age > CREATE_DRAFT_MAX_AGE_MS) return null;
  return readFields(item);
}

function readFields(value: unknown): CreateDraftFields | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const item = value as Record<string, unknown>;
  if (typeof item.title !== "string") return null;
  const title = cleanTitle(item.title);
  const intent = item.intent === "fixed" ? "fixed" : item.intent === "schedule" ? "schedule" : null;
  if (!intent) return null;
  const dateMode = DATE_MODES.includes(item.dateMode as DateMode) ? (item.dateMode as DateMode) : null;
  if (!dateMode) return null;
  const rangeStart = optionalDay(item.rangeStart);
  const rangeEnd = optionalDay(item.rangeEnd);
  if (rangeStart === undefined || rangeEnd === undefined) return null;
  const excludedDays = calendarDays(item.excludedDays);
  const specificDays = calendarDays(item.specificDays);
  if (!excludedDays || !specificDays) return null;
  const specificDatetimes = datetimeKeys(item.specificDatetimes);
  if (!specificDatetimes) return null;
  const newDate = optionalDay(item.newDate);
  if (newDate === undefined) return null;
  const newTimeMinutes = halfHour(item.newTimeMinutes, false);
  const timeStartMinutes = halfHour(item.timeStartMinutes, false);
  const timeEndMinutes = halfHour(item.timeEndMinutes, true);
  if (newTimeMinutes == null || timeStartMinutes == null || timeEndMinutes == null) return null;
  if (!isSlotDuration(item.slotDurationMinutes)) return null;
  if (typeof item.timezone !== "string" || !isSelectableTimeZone(item.timezone)) return null;
  if (typeof item.timezoneForcedOpen !== "boolean") return null;
  if (typeof item.allowMaybe !== "boolean") return null;
  const fixedBlocks = readDraftFixedBlocks(item.fixedBlocks);
  if (!fixedBlocks) return null;
  return {
    title,
    intent,
    dateMode,
    rangeStart,
    rangeEnd,
    excludedDays,
    specificDays,
    specificDatetimes,
    newDate,
    newTimeMinutes,
    timeStartMinutes,
    timeEndMinutes,
    slotDurationMinutes: item.slotDurationMinutes,
    timezone: item.timezone,
    timezoneForcedOpen: item.timezoneForcedOpen,
    allowMaybe: item.allowMaybe,
    fixedBlocks,
  };
}

function readDraftFixedBlocks(value: unknown): CreateDraftFixedBlock[] | null {
  if (!Array.isArray(value) || value.length === 0 || value.length > MAX_FIXED_BLOCKS) return null;
  const read = readFixedBlocks(value);
  if (!read.ok) return null;
  return read.blocks.map((block) => ({
    date: block.date,
    startMinutes: block.startMinutes,
    endMinutes: block.endMinutes,
  }));
}

function optionalDay(value: unknown): string | null | undefined {
  if (value == null) return null;
  if (typeof value !== "string" || !isCalendarDay(value)) return undefined;
  return value;
}

function calendarDays(value: unknown): string[] | null {
  if (!Array.isArray(value)) return null;
  const days: string[] = [];
  for (const item of value) {
    if (typeof item !== "string" || !isCalendarDay(item)) return null;
    days.push(item);
  }
  return [...new Set(days)].sort();
}

function datetimeKeys(value: unknown): string[] | null {
  if (!Array.isArray(value)) return null;
  const keys = parseSpecificDatetimes(value.filter((item): item is string => typeof item === "string"));
  // A non-string or a bad clock means the stored list is not the form's list.
  if (keys.length !== value.length) return null;
  return keys;
}

function halfHour(value: unknown, allowMidnightEnd: boolean): number | null {
  if (typeof value !== "number" || !Number.isInteger(value)) return null;
  if (value % 30 !== 0) return null;
  if (value < 0) return null;
  if (allowMidnightEnd) {
    if (value > 24 * 60) return null;
  } else if (value > 23 * 60 + 30) {
    return null;
  }
  return value;
}

function cleanTitle(title: string): string {
  return title
    .replace(/[\r\n]+/g, " ")
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .trim()
    .slice(0, EVENT_TITLE_MAX);
}

function serializeComparable(fields: CreateDraftFields): string {
  return JSON.stringify({
    title: fields.title.trim(),
    intent: fields.intent,
    dateMode: fields.dateMode,
    rangeStart: fields.rangeStart,
    rangeEnd: fields.rangeEnd,
    excludedDays: fields.excludedDays,
    specificDays: fields.specificDays,
    specificDatetimes: fields.specificDatetimes,
    newDate: fields.newDate,
    newTimeMinutes: fields.newTimeMinutes,
    timeStartMinutes: fields.timeStartMinutes,
    timeEndMinutes: fields.timeEndMinutes,
    slotDurationMinutes: fields.slotDurationMinutes,
    timezone: fields.timezone,
    timezoneForcedOpen: fields.timezoneForcedOpen,
    allowMaybe: fields.allowMaybe,
    fixedBlocks: fields.fixedBlocks,
  });
}

function browserStorage(): CreateDraftStorage | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function safeGet(storage: CreateDraftStorage): string | null {
  try {
    return storage.getItem(CREATE_DRAFT_STORAGE_KEY);
  } catch {
    return null;
  }
}

function safeRemove(storage: CreateDraftStorage): void {
  try {
    storage.removeItem(CREATE_DRAFT_STORAGE_KEY);
  } catch {
    // Blocked storage cannot drop a key. The form still opens blank.
  }
}
