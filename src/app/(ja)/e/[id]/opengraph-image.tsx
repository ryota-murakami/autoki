import { getEventById } from "@/lib/events";
import { formatEventOgPeriod } from "@/lib/event-og";
import { renderEventOpenGraphImage, staticEventOgResponse } from "@/lib/event-og-image";
import { isPublicId } from "@/lib/public-id";
import { OG_IMAGE_HEIGHT, OG_IMAGE_WIDTH } from "@/lib/site";

export const alt = "あうとき (Autoki)";
export const size = { width: OG_IMAGE_WIDTH, height: OG_IMAGE_HEIGHT };
export const contentType = "image/png";
/** Edited titles show up on the next unfurl without pinning the card forever. */
export const revalidate = 60;
export const runtime = "nodejs";

/**
 * Japanese share card for `/e/[id]`.
 *
 * Unfurl bots request this image, not the HTML page, so {@link PageViewTracker}
 * does not run and this module does not call analytics. A missing event or a
 * failed read returns the common PNG.
 *
 * @param params - Route id.
 * @returns 1200×630 PNG.
 */
export default async function EventOpenGraphImage({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Response> {
  const { id } = await params;
  try {
    // A non-id never hits the database. The common card is enough.
    if (!isPublicId(id)) return staticEventOgResponse("ja");
    const event = await getEventById(id);
    if (!event) return staticEventOgResponse("ja");
    const period = formatEventOgPeriod(event, "ja");
    const png = await renderEventOpenGraphImage("ja", event, period);
    return new Response(Buffer.from(png), { headers: { "Content-Type": "image/png" } });
  } catch (error) {
    console.error("event og image failed", error);
    return staticEventOgResponse("ja");
  }
}
