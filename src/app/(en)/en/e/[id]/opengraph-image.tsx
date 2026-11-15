import { getEventById } from "@/lib/events";
import { formatEventOgPeriod } from "@/lib/event-og";
import { renderEventOpenGraphImage, staticEventOgResponse } from "@/lib/event-og-image";
import { isPublicId } from "@/lib/public-id";
import { OG_IMAGE_HEIGHT, OG_IMAGE_WIDTH } from "@/lib/site";

export const alt = "Autoki";
export const size = { width: OG_IMAGE_WIDTH, height: OG_IMAGE_HEIGHT };
export const contentType = "image/png";
/** Edited titles show up on the next unfurl without pinning the card forever. */
export const revalidate = 60;
export const runtime = "nodejs";

/**
 * English share card for `/en/e/[id]`.
 *
 * Same rules as the Japanese card: no analytics, and a failed or missing
 * event falls back to the common English PNG.
 *
 * @param params - Route id.
 * @returns 1200×630 PNG.
 */
export default async function EnglishEventOpenGraphImage({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Response> {
  const { id } = await params;
  try {
    if (!isPublicId(id)) return staticEventOgResponse("en");
    const event = await getEventById(id);
    if (!event) return staticEventOgResponse("en");
    const period = formatEventOgPeriod(event, "en");
    const png = await renderEventOpenGraphImage("en", event, period);
    return new Response(Buffer.from(png), { headers: { "Content-Type": "image/png" } });
  } catch (error) {
    console.error("event og image failed", error);
    return staticEventOgResponse("en");
  }
}
