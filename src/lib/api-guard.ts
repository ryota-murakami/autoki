import { NextRequest, NextResponse } from "next/server";
import { rateLimitResponse } from "@/lib/rate-limit";

/**
 * 429 body shared by {@link guardWrite} and the process-wide create cap.
 *
 * @param retryAfterSeconds - `Retry-After` value in seconds.
 * @returns The JSON response.
 */
export function tooManyResponse(retryAfterSeconds: number): NextResponse {
  return NextResponse.json(
    { error: "rate_limited" },
    {
      status: 429,
      headers: {
        "Retry-After": String(retryAfterSeconds),
        "Cache-Control": "no-store",
      },
    },
  );
}

/**
 * Reject a write that is too frequent or too large, then parse JSON.
 *
 * Create, availability, edit, confirm, and slot routes call this before
 * libSQL. The window is per isolate, so it slows one instance rather than
 * sharing a counter across Vercel.
 *
 * @param request - App Router request.
 * @param bucket - Rate-limit name (`create`, `answer`, `edit`, `analytics`).
 * @param limit - Hits allowed per minute for this client.
 * @param maxChars - Maximum JSON body length.
 * @returns The parsed value, or a response the route should return as-is.
 * @example
 * ```ts
 * const guarded = await guardWrite(request, "create", 10, 32_768);
 * ```
 */
export async function guardWrite(
  request: NextRequest,
  bucket: string,
  limit: number,
  maxChars: number,
): Promise<{ ok: true; value: unknown } | { ok: false; response: NextResponse }> {
  const limited = rateLimitResponse(request, bucket, limit);
  if (limited) {
    return { ok: false, response: tooManyResponse(limited.retryAfterSeconds) };
  }

  const declared = Number(request.headers.get("content-length") ?? "");
  if (Number.isFinite(declared) && declared > maxChars) {
    return {
      ok: false,
      response: NextResponse.json({ error: "body_too_large" }, { status: 413 }),
    };
  }

  let raw = "";
  try {
    raw = await request.text();
  } catch {
    return {
      ok: false,
      response: NextResponse.json({ error: "invalid_json" }, { status: 400 }),
    };
  }
  if (raw.length > maxChars) {
    return {
      ok: false,
      response: NextResponse.json({ error: "body_too_large" }, { status: 413 }),
    };
  }

  try {
    return { ok: true, value: JSON.parse(raw) as unknown };
  } catch {
    return {
      ok: false,
      response: NextResponse.json({ error: "invalid_json" }, { status: 400 }),
    };
  }
}
