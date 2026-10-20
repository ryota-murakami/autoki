import { isOccasionId } from "@/lib/occasions/meta";

const ZONE_PATTERN = /^[A-Za-z0-9_+/-]{1,64}$/;
const TEMPLATE_PATTERN = /^[a-z0-9-]{1,40}$/;

export type CreatePrefill = {
  timezone: string | null;
  withTimezone: string | null;
  title: string | null;
  template: string | null;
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
 * Read time-difference deep links into the create form.
 *
 * Pair pages link to `/create?tz=&with=&title=`. Triggered when the
 * create page mounts.
 *
 * @param search - `location.search` or a query string without `?`.
 * @returns Sanitized organizer zone, counterpart zone, title, and template id.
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
  return {
    timezone: tz && isSelectableTimeZone(tz) ? tz : null,
    withTimezone: withTz && isSelectableTimeZone(withTz) ? withTz : null,
    title: title ? title.slice(0, 80) : null,
    // Unknown ids are ignored so `/create` without a real template is unchanged.
    template: TEMPLATE_PATTERN.test(template) && isOccasionId(template) ? template : null,
  };
}
