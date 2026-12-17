import { EVENT_TITLE_MAX } from "@/lib/event-draft";
import { readFixedBlocks } from "@/lib/fixed-attendance";
import type { Locale } from "@/lib/i18n/messages";
import { isOccasionId } from "@/lib/occasions/meta";
import { isPublicId } from "@/lib/public-id";
import {
  isCalendarDay,
  isSlotDuration,
  parseSpecificDatetimes,
  type DateMode,
} from "@/lib/slots";

const ZONE_PATTERN = /^[A-Za-z0-9_+/-]{1,64}$/;
const TEMPLATE_PATTERN = /^[a-z0-9-]{1,40}$/;

export type CreatePrefill = {
  timezone: string | null;
  withTimezone: string | null;
  title: string | null;
  template: string | null;
  /** Public id from `?from=`. Invalid shapes stay null so the form stays blank. */
  from: string | null;
};

/**
 * Create-form state copied from a public event.
 *
 * {@link createSeedFromPublicEvent} builds this from `GET /api/events/:id`.
 * The create form uses the same fields an edit seed uses. The organizer
 * key is not part of this shape.
 */
export type CreateFormSeed = {
  title: string;
  organizerTimezone: string;
  dateMode: DateMode;
  rangeStart: string | null;
  rangeEnd: string | null;
  specificDays: string[];
  specificDatetimes: string[];
  fixedBlocks: { date: string; startMinutes: number; endMinutes: number }[];
  timeStartMinutes: number | null;
  timeEndMinutes: number | null;
  slotDurationMinutes: number | null;
  /** False copies a schedule poll that turned たぶん off. Omitted stays on. */
  allowMaybe?: boolean;
  /**
   * Days left out of a copied range. Empty or omitted keeps every day.
   * Other modes leave this empty.
   */
  excludedDays?: string[];
};

/**
 * Accept an IANA zone that `Intl` can format.
 *
 * The create form calls this before applying `?tz=` / `?with=` so a
 * crafted query cannot put an arbitrary string into the timezone select.
 *
 * @param value - Raw query value.
 * @returns Whether the zone is safe to select.
 * @example
 * ```ts
 * isSelectableTimeZone("Asia/Tokyo");
 * ```
 */
export function isSelectableTimeZone(value: string): boolean {
  if (!ZONE_PATTERN.test(value)) return false;
  try {
    Intl.DateTimeFormat("en-US", { timeZone: value }).format(0);
    return true;
  } catch {
    return false;
  }
}

/**
 * Occasion id safe to store on a `create_event` row.
 *
 * `POST /api/events` calls this with the optional `template` field from the
 * create form. Unknown ids are dropped so a crafted body cannot invent a
 * breakdown bucket. The event row itself does not store this.
 *
 * @param value - Raw `template` from the JSON body.
 * @returns A catalog id, or null.
 * @example
 * ```ts
 * readCreateTemplate("bonenkai");
 * ```
 */
export function readCreateTemplate(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const id = value.trim();
  // Same shape {@link parseCreatePrefill} accepts, and it must be a real occasion.
  if (!TEMPLATE_PATTERN.test(id) || !isAcceptedCreateTemplate(id)) return null;
  // The seasonal button uses the slug. Analytics stays on the catalog id.
  if (id === "dosokai") return "reunion";
  return id;
}

/**
 * Whether `template` may fill the create form.
 *
 * {@link parseCreatePrefill} and {@link readCreateTemplate} call this.
 * `dosokai` is the Japanese slug: the guide's button, not a second occasion.
 *
 * @param id - Trimmed query or JSON value.
 * @returns True for a catalog id or the dosokai seasonal alias.
 */
function isAcceptedCreateTemplate(id: string): boolean {
  if (isOccasionId(id)) return true;
  return id === "dosokai";
}

/**
 * Read time-difference deep links into the create form.
 *
 * Pair pages link to `/create?tz=&with=&title=`. Triggered when the
 * create page mounts.
 *
 * @param search - `location.search` or a query string without `?`.
 * @returns Sanitized organizer zone, counterpart zone, title, template id, and source event id.
 * @example
 * ```ts
 * parseCreatePrefill("?tz=Asia/Tokyo&with=America/New_York&title=東京%20×%20ニューヨーク");
 * ```
 */
export function parseCreatePrefill(search: string): CreatePrefill {
  const params = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
  const tz = params.get("tz");
  const withTz = params.get("with");
  const title = params.get("title")?.replace(/[\r\n]+/g, " ").trim() ?? "";
  const template = params.get("template")?.trim() ?? "";
  const from = params.get("from")?.trim() ?? "";
  return {
    timezone: tz && isSelectableTimeZone(tz) ? tz : null,
    withTimezone: withTz && isSelectableTimeZone(withTz) ? withTz : null,
    title: title ? title.slice(0, 80) : null,
    // Unknown ids are ignored so `/create` without a real template is unchanged.
    template: TEMPLATE_PATTERN.test(template) && isAcceptedCreateTemplate(template) ? template : null,
    // Same shape as route ids. A path or a secret never becomes a fetch.
    from: isPublicId(from) ? from : null,
  };
}

const JA_FOLLOW_UP_SUFFIX = "の続き";
const EN_FOLLOW_UP_PREFIX = "Follow-up: ";

/**
 * Suggest a title for the event someone just answered.
 *
 * The create form calls this while copying a public event. Japanese keeps
 * the source title when it already ends in 続き or （続き）, and otherwise adds
 * 「の続き」. English reuses a title that already starts with `Follow-up:`.
 *
 * @param title - Public event title.
 * @param locale - Create-page language. The suffix follows the page, not the source.
 * @returns A title within {@link EVENT_TITLE_MAX}, or empty when the source title is blank.
 * @example
 * ```ts
 * followUpTitle("１２月８日ウェビナー打ち合わせ", "ja");
 * ```
 */
export function followUpTitle(title: string, locale: Locale): string {
  const cleaned = title.replace(/[\u0000-\u001f\u007f]/g, "").replace(/[\r\n]+/g, " ").trim();
  if (!cleaned) return "";

  // Already a continuation, including 「（続き）」. Do not stack another suffix.
  if (locale === "ja" && /続き[）)]?$/.test(cleaned)) {
    return cleaned.slice(0, EVENT_TITLE_MAX);
  }
  if (locale === "en" && /^follow-up\s*:/i.test(cleaned)) {
    return cleaned.slice(0, EVENT_TITLE_MAX);
  }

  if (locale === "en") {
    const room = EVENT_TITLE_MAX - EN_FOLLOW_UP_PREFIX.length;
    return `${EN_FOLLOW_UP_PREFIX}${cleaned.slice(0, Math.max(0, room))}`;
  }

  const room = EVENT_TITLE_MAX - JA_FOLLOW_UP_SUFFIX.length;
  return `${cleaned.slice(0, Math.max(0, room))}${JA_FOLLOW_UP_SUFFIX}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function calendarDays(value: unknown): string[] {
  let list: unknown = value;
  if (typeof value === "string") {
    try {
      list = JSON.parse(value) as unknown;
    } catch {
      return [];
    }
  }
  if (!Array.isArray(list)) return [];
  const days = list.filter((item): item is string => typeof item === "string" && isCalendarDay(item));
  return [...new Set(days)].sort();
}

/** Half-hour clock the create form's selects can show, including 24:00. */
function clockMinutes(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isInteger(value)) return null;
  if (value < 0 || value > 24 * 60 || value % 30 !== 0) return null;
  return value;
}

/**
 * Daily window from minute columns, or from legacy whole hours.
 *
 * @param minutes - `timeStartMinutes` / `timeEndMinutes` from the public event.
 * @param hour - Legacy `timeStart` / `timeEnd` when the minute column is empty.
 */
function windowMinutes(minutes: unknown, hour: unknown): number | null {
  const direct = clockMinutes(minutes);
  if (direct != null) return direct;
  if (typeof hour !== "number" || !Number.isInteger(hour)) return null;
  return clockMinutes(hour * 60);
}

/**
 * Turn a public event payload into create-form state.
 *
 * `/create?from=` fetches `GET /api/events/:id` (no organizer key) and calls
 * this. A bad id, a failed fetch, or a body that is not a usable event
 * returns null so the form stays blank. Extra fields such as an organizer
 * key are ignored.
 *
 * @param body - JSON from the public event route.
 * @param locale - UI language for {@link followUpTitle}.
 * @returns Fields the create form can open, or null when nothing safe can be copied.
 * @example
 * ```ts
 * createSeedFromPublicEvent({ title: "定例", organizerTimezone: "Asia/Tokyo", dateMode: "range", rangeStart: "2026-12-08", rangeEnd: "2026-12-10", timeStartMinutes: 600, timeEndMinutes: 1080, slotDurationMinutes: 60 }, "ja");
 * ```
 */
export function createSeedFromPublicEvent(body: unknown, locale: Locale): CreateFormSeed | null {
  if (!isRecord(body)) return null;

  const title = typeof body.title === "string" ? followUpTitle(body.title, locale) : "";
  const zone = typeof body.organizerTimezone === "string" ? body.organizerTimezone.trim() : "";
  if (!title || !isSelectableTimeZone(zone)) return null;

  const dateMode = body.dateMode;
  if (
    dateMode !== "range" &&
    dateMode !== "specific" &&
    dateMode !== "datetimes" &&
    dateMode !== "fixed"
  ) {
    return null;
  }

  const rangeStart =
    typeof body.rangeStart === "string" && isCalendarDay(body.rangeStart) ? body.rangeStart : null;
  const rangeEnd =
    typeof body.rangeEnd === "string" && isCalendarDay(body.rangeEnd) ? body.rangeEnd : null;
  const specificDays = calendarDays(body.specificDays);
  const excludedDays =
    dateMode === "range" && rangeStart && rangeEnd
      ? calendarDays(body.excludedDays).filter((day) => day >= rangeStart && day <= rangeEnd)
      : [];
  const specificDatetimes = parseSpecificDatetimes(
    Array.isArray(body.specificDatetimes) || typeof body.specificDatetimes === "string"
      ? body.specificDatetimes
      : null,
  );
  const fixedRead = dateMode === "fixed" ? readFixedBlocks(body.fixedBlocks) : null;
  const fixedBlocks =
    fixedRead && fixedRead.ok
      ? fixedRead.blocks.map((block) => ({
          date: block.date,
          startMinutes: block.startMinutes,
          endMinutes: block.endMinutes,
        }))
      : [];

  // A mode with no days is not a copy. Leave the form blank instead of inventing dates.
  if (dateMode === "range" && (!rangeStart || !rangeEnd || rangeStart > rangeEnd)) return null;
  if (dateMode === "specific" && specificDays.length === 0) return null;
  if (dateMode === "datetimes" && specificDatetimes.length === 0) return null;
  if (dateMode === "fixed" && fixedBlocks.length === 0) return null;

  const timeStartMinutes =
    dateMode === "datetimes" ? null : windowMinutes(body.timeStartMinutes, body.timeStart);
  const timeEndMinutes =
    dateMode === "datetimes" ? null : windowMinutes(body.timeEndMinutes, body.timeEnd);
  // Range and specific days need a window. Fixed blocks carry their own clocks.
  if (
    (dateMode === "range" || dateMode === "specific") &&
    (timeStartMinutes == null || timeEndMinutes == null || timeEndMinutes <= timeStartMinutes)
  ) {
    return null;
  }

  return {
    title,
    organizerTimezone: zone,
    dateMode,
    rangeStart: dateMode === "range" ? rangeStart : null,
    rangeEnd: dateMode === "range" ? rangeEnd : null,
    specificDays: dateMode === "specific" ? specificDays : [],
    specificDatetimes: dateMode === "datetimes" ? specificDatetimes : [],
    fixedBlocks: dateMode === "fixed" ? fixedBlocks : [],
    timeStartMinutes,
    timeEndMinutes,
    // The create API only stores 30 / 60 / 90 / 120. Anything else stays the form default.
    slotDurationMinutes:
      dateMode === "datetimes" || dateMode === "fixed"
        ? null
        : isSlotDuration(body.slotDurationMinutes)
          ? body.slotDurationMinutes
          : null,
    // A copied schedule poll keeps the maybe switch. Attendance always allows 未定.
    allowMaybe: dateMode === "fixed" ? true : body.allowMaybe !== false,
    excludedDays,
  };
}

/**
 * Copy of a public event with calendar days before `today` removed.
 *
 * {@link CreateEventForm} calls this when `?from=` fills the form, including
 * an organizer opening the next round. A finished gathering must not reopen
 * on days that already ended. The title, time zone, daily window, slot
 * length, and maybe switch stay. A range that ended before `today` is
 * cleared so the form's own upcoming week is used. A range that still has
 * a later end starts on `today`. Specific days, datetimes, and attendance
 * blocks keep only days on or after `today`.
 *
 * @param seed - Fields from {@link createSeedFromPublicEvent}.
 * @param today - `yyyy-MM-dd` in the event's time zone.
 * @returns The same settings, without days before `today`.
 * @example
 * ```ts
 * seedKeepingUpcomingDays(seed, "2026-11-26");
 * ```
 */
export function seedKeepingUpcomingDays(seed: CreateFormSeed, today: string): CreateFormSeed {
  // A bad clock must not wipe a copy. The form still has the original days.
  if (!isCalendarDay(today)) return seed;

  if (seed.dateMode === "range") {
    const end = seed.rangeEnd;
    const start = seed.rangeStart;
    // Nothing left to answer. The form's default week replaces the old range.
    if (!end || !isCalendarDay(end) || end < today) {
      return { ...seed, rangeStart: null, rangeEnd: null, excludedDays: [] };
    }
    // The start already passed, and the end has not. Begin today.
    const nextStart = start && isCalendarDay(start) && start >= today ? start : today;
    const excluded = (seed.excludedDays ?? []).filter(
      (day) => isCalendarDay(day) && day >= nextStart && day <= end,
    );
    return { ...seed, rangeStart: nextStart, rangeEnd: end, excludedDays: excluded };
  }

  if (seed.dateMode === "specific") {
    return {
      ...seed,
      specificDays: seed.specificDays.filter((day) => isCalendarDay(day) && day >= today),
    };
  }

  if (seed.dateMode === "datetimes") {
    return {
      ...seed,
      specificDatetimes: seed.specificDatetimes.filter((key) => {
        const day = key.slice(0, 10);
        return isCalendarDay(day) && day >= today;
      }),
    };
  }

  return {
    ...seed,
    fixedBlocks: seed.fixedBlocks.filter((block) => isCalendarDay(block.date) && block.date >= today),
  };
}
