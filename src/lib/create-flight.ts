/**
 * Mutable flag that lives for one create-form mount.
 *
 * React state disables the button only after a paint. A second click in
 * that gap still submits. The form holds this on a ref and passes it here.
 */
export type CreateFlight = { current: boolean };

/** What {@link submitCreateEvent} returns to the create form. */
export type SubmitCreateResult =
  | { status: "ignored" }
  | { status: "failed"; error: string }
  | {
      status: "created";
      id: string;
      organizerKey: string;
      createdPath: string;
    };

/**
 * POST one event, and ignore another submit until that POST fails.
 *
 * The create form calls this from its submit handler. The flag flips true
 * before `fetch`, so a double-click (or Enter plus click) cannot send a
 * second request while the first is in flight or after it succeeded.
 * A non-OK response or a thrown network error clears the flag so the
 * button can be used again.
 *
 * @param flight - Form-lifetime guard. Not React state.
 * @param body - Create payload. The idempotency key is added here.
 * @param idempotencyKey - UUID generated once when the form is mounted.
 * @param options - `fetchImpl` replaces `fetch` in tests. `onStart` runs synchronously when this call wins the guard, before the request. `headers` carries the visitor id and the internal flag.
 * @returns `ignored` when a create is already running or already succeeded.
 * @throws When `fetch` rejects. The guard is cleared first.
 *
 * @example
 * ```ts
 * const flight = { current: false };
 * await submitCreateEvent(flight, { title: "定例" }, crypto.randomUUID());
 * ```
 */
export async function submitCreateEvent(
  flight: CreateFlight,
  body: Record<string, unknown>,
  idempotencyKey: string,
  options?: {
    fetchImpl?: typeof fetch;
    onStart?: () => void;
    headers?: Record<string, string>;
  },
): Promise<SubmitCreateResult> {
  // The second click lands here before React paints the button disabled.
  if (flight.current) return { status: "ignored" };
  flight.current = true;
  options?.onStart?.();

  const fetchImpl = options?.fetchImpl ?? fetch;
  try {
    const response = await fetchImpl("/api/events", {
      method: "POST",
      headers: options?.headers ?? { "Content-Type": "application/json" },
      body: JSON.stringify({ ...body, idempotencyKey }),
    });
    let data: {
      error?: unknown;
      id?: unknown;
      organizerKey?: unknown;
      createdPath?: unknown;
    } = {};
    try {
      data = (await response.json()) as typeof data;
    } catch {
      // The body did not confirm a saved event, so a retry is safe.
      flight.current = false;
      return { status: "failed", error: "generic" };
    }
    if (!response.ok || typeof data.id !== "string") {
      flight.current = false;
      return {
        status: "failed",
        error: typeof data.error === "string" ? data.error : "generic",
      };
    }
    const organizerKey = typeof data.organizerKey === "string" ? data.organizerKey : "";
    const createdPath =
      typeof data.createdPath === "string"
        ? data.createdPath
        : `/e/${data.id}/created?key=${encodeURIComponent(organizerKey)}`;
    // Success keeps the guard. Navigation unmounts the form.
    return { status: "created", id: data.id, organizerKey, createdPath };
  } catch (error) {
    flight.current = false;
    throw error;
  }
}
