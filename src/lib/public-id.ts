/** Event and answer ids minted by nanoid. Quotes and spaces are not ids. */
const PUBLIC_ID = /^[A-Za-z0-9_-]{1,32}$/;

/**
 * Accept a route id before it is used in a query.
 *
 * API routes call this so a non-id never reaches libSQL. Values are still
 * bound as parameters. The check only rejects shapes this app does not mint.
 *
 * @param value - `params.id` or a client-supplied answer id.
 * @returns Whether the value is a short public id.
 * @example
 * ```ts
 * isPublicId("evtSlots01");
 * ```
 */
export function isPublicId(value: string): boolean {
  return PUBLIC_ID.test(value);
}
