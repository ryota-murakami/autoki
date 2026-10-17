import { NextRequest, NextResponse } from "next/server";
import { trackAnalytics, readVisitorIdFromRequest } from "@/lib/analytics";
import { isAnalyticsType } from "@/lib/analytics-types";
import {
  isBotUserAgent,
  referrerHost,
  sanitizePath,
  sanitizeVisitorId,
  VISITOR_COOKIE_NAME,
} from "@/lib/analytics-shared";
import { getSiteUrl } from "@/lib/site";

/**
 * Ingest first-party analytics events from the client tracker.
 *
 * Drops obvious crawler UAs, attaches the anonymous visitor id, and stores
 * path + referrer host as columns. Auth is intentionally open: this only
 * accepts an allowlisted `type` and never stores secrets.
 *
 * @example POST /api/analytics
 */
export async function POST(request: NextRequest) {
  try {
    if (isBotUserAgent(request.headers.get("user-agent"))) {
      return NextResponse.json({ ok: true });
    }

    const body = (await request.json()) as {
      type?: string;
      visitorId?: string;
      metadata?: Record<string, unknown>;
    };

    if (!body.type || !isAnalyticsType(body.type)) {
      return NextResponse.json({ error: "invalid_type" }, { status: 400 });
    }

    const visitorId =
      sanitizeVisitorId(body.visitorId) ?? readVisitorIdFromRequest(request);
    const metadata = { ...body.metadata };
    const path = sanitizePath(metadata.path);
    const referrerRaw =
      typeof metadata.referrer === "string"
        ? metadata.referrer
        : request.headers.get("referer");
    const host = referrerHost(referrerRaw, getSiteUrl());

    // Persist host/path as columns; do not keep raw referrer URLs in JSON.
    delete metadata.referrer;

    await trackAnalytics({
      type: body.type,
      metadata: Object.keys(metadata).length > 0 ? metadata : undefined,
      visitorId,
      path,
      referrerHost: host,
    });

    const response = NextResponse.json({ ok: true });
    if (visitorId) {
      response.cookies.set(VISITOR_COOKIE_NAME, visitorId, {
        path: "/",
        maxAge: 60 * 60 * 24 * 365,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        httpOnly: false,
      });
    }
    return response;
  } catch (error) {
    console.error("analytics ingest failed", error);
    return NextResponse.json({ error: "internal_error" }, { status: 500 });
  }
}
