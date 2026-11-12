/**
 * How long a repeated create with the same key returns the first event.
 *
 * Long enough for a slow response and a second click before the created
 * page opens. Short enough that a much later submit is a new event.
 */
export const CREATE_IDEMPOTENCY_WINDOW_MS = 2 * 60 * 1000;

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * Accept a client-generated create key, or report that it is unusable.
 *
 * `POST /api/events` calls this before insert. A missing key stays
 * compatible with older clients. A present key must be a UUID so a huge
 * string is not stored on `events.idempotency_key`.
 *
 * @param value - `idempotencyKey` from the JSON body.
 * @returns The normalized key, null when the field is absent, or `"invalid"`.
 *
 * @example
 * ```ts
 * readIdempotencyKey(undefined);
 * ```
 */
export function readIdempotencyKey(value: unknown): string | null | "invalid" {
  if (value == null || value === "") return null;
  if (typeof value !== "string") return "invalid";
  const key = value.trim().toLowerCase();
  if (!UUID_RE.test(key)) return "invalid";
  return key;
}

/**
 * True when a stored create is still the one a repeat POST should return.
 *
 * The create route calls this after it finds `events.idempotency_key`.
 * A key older than {@link CREATE_IDEMPOTENCY_WINDOW_MS} is not replayed.
 *
 * @param createdAt - `events.created_at` ISO timestamp.
 * @param now - Clock, so tests can age a row without sleeping.
 * @returns Whether the row is inside the replay window.
 *
 * @example
 * ```ts
 * isFreshIdempotency("2026-11-11T12:28:28.524Z", Date.parse("2026-11-11T12:28:30.703Z"));
 * ```
 */
export function isFreshIdempotency(createdAt: string, now = Date.now()): boolean {
  const created = Date.parse(createdAt);
  if (!Number.isFinite(created)) return false;
  return now - created <= CREATE_IDEMPOTENCY_WINDOW_MS;
}

/**
 * True when SQLite rejected the insert because that key is already taken,
 * or this write lost the lock to the request that took it.
 *
 * The create route calls this in the insert `catch` so the loser returns
 * the winner's event instead of a 500.
 *
 * @param error - Rejection from Drizzle or libSQL, including `cause`.
 * @returns Whether the caller should look up the existing row.
 *
 * @example
 * ```ts
 * isIdempotencyConflict(new Error("SQLITE_CONSTRAINT: UNIQUE constraint failed: events.idempotency_key"));
 * ```
 */
export function isIdempotencyConflict(error: unknown): boolean {
  const parts: string[] = [];
  let current: unknown = error;
  // Drizzle wraps the libSQL error. Walk a few causes so the code is visible.
  for (let depth = 0; depth < 5 && current != null; depth += 1) {
    if (current instanceof Error) {
      parts.push(current.message);
      const code = (current as { code?: unknown }).code;
      if (typeof code === "string") parts.push(code);
      current = (current as { cause?: unknown }).cause;
      continue;
    }
    parts.push(String(current));
    break;
  }
  return /SQLITE_CONSTRAINT|UNIQUE constraint failed|SQLITE_BUSY|database is locked/i.test(
    parts.join(" "),
  );
}
