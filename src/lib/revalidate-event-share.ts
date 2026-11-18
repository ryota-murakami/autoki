import { eventOgImagePath } from "@/lib/event-og";

/**
 * Drop cached share HTML and OG cards after a title or candidate-day edit.
 *
 * The edit and slot routes call this once the row is saved. The pages also
 * revalidate on a one-minute timer, so a save that cannot reach the cache
 * API still shows up on the next unfurl. A cache error must not fail the save.
 *
 * @param id - Public event id.
 * @example
 * ```ts
 * await revalidateEventShare("abc");
 * ```
 */
export async function revalidateEventShare(id: string): Promise<void> {
  const paths = [
    `/e/${id}`,
    `/en/e/${id}`,
    `/ko/e/${id}`,
    eventOgImagePath(id, "ja"),
    eventOgImagePath(id, "en"),
    eventOgImagePath(id, "ko"),
  ];
  try {
    const { revalidatePath } = await import("next/cache");
    for (const path of paths) {
      revalidatePath(path);
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    // Route tests call the handler outside a Next request. The one-minute
    // revalidate on the page still refreshes the card.
    if (message.includes("static generation store missing")) return;
    console.error("event share revalidate failed", error);
  }
}
