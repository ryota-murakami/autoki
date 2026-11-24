import { NextRequest, NextResponse } from "next/server";
import { guardWrite } from "@/lib/api-guard";
import {
  analyticsContextFromRequest,
  mergeUtm,
  readVisitorIdFromRequest,
  trackAnalytics,
} from "@/lib/analytics";
import { isAnalyticsType } from "@/lib/analytics-types";
import {
  INTERNAL_CLIENT_HEADER,
  INTERNAL_COOKIE_NAME,
  isInternalTraffic,
  referrerHost,
  resolveVisitRef,
  sanitizeAnalyticsMetadata,
  sanitizePath,
  sanitizeVisitorId,
  VISITOR_COOKIE_NAME,
} from "@/lib/analytics-shared";
import { getSiteUrl } from "@/lib/site";

/**
 * Ingest first-party analytics events from the client tracker.
 *
 * Stores a coarse UA class (including bots), the internal-traffic flag, and
 * UTM columns. Bots are kept so the summary can count them separately.
 * Auth is intentionally open: this only accepts an allowlisted `type`.
 *
 * @example POST /api/analytics
 */
export async function POST(request: NextRequest) {
  try {
    const guarded = await guardWrite(request, "analytics", 180, 8_192);
    if (!guarded.ok) return guarded.response;
    const body = guarded.value as {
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
    const context = analyticsContextFromRequest(request);
    const utm = mergeUtm(
      {
        source: metadata.utmSource,
        medium: metadata.utmMedium,
        campaign: metadata.utmCampaign,
      },
      {
        source: context.utmSource,
        medium: context.utmMedium,
        campaign: context.utmCampaign,
      },
    );
    // Client ref (page query or session) wins. Product Hunt's host fills a bare referrer.
    const metadataRef = typeof metadata.ref === "string" ? metadata.ref : null;
    const ref = resolveVisitRef([metadataRef, context.ref], host);

    // Persist host/path/utm/ref as columns; do not keep raw referrer URLs in JSON.
    delete metadata.referrer;
    delete metadata.utmSource;
    delete metadata.utmMedium;
    delete metadata.utmCampaign;
    delete metadata.ref;

    await trackAnalytics({
      type: body.type,
      metadata: sanitizeAnalyticsMetadata(metadata),
      visitorId,
      path,
      referrerHost: host,
      uaClass: context.uaClass,
      // Body referrer wins over the request Referer, so a localhost document.referrer
      // is internal even when this POST itself came from autoki.app.
      internal: isInternalTraffic({
        cookie: request.cookies.get(INTERNAL_COOKIE_NAME)?.value,
        referrerHostName: host,
        // The fetch Referer is the page the visitor is on, including `?internal=1`.
        pageUrl: request.headers.get("referer"),
        requestUrl: request.url,
        header: request.headers.get(INTERNAL_CLIENT_HEADER),
      })
        ? 1
        : 0,
      utmSource: utm.source,
      utmMedium: utm.medium,
      utmCampaign: utm.campaign,
      ref,
      language: context.language,
      country: context.country,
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
