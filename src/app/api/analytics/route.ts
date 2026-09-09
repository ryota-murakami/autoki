import { NextRequest, NextResponse } from "next/server";
import { isAnalyticsType, trackAnalytics } from "@/lib/analytics";

/** Ingest first-party analytics events from client or server. @example POST /api/analytics */
export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      type?: string;
      metadata?: Record<string, unknown>;
    };

    if (!body.type || !isAnalyticsType(body.type)) {
      return NextResponse.json({ error: "invalid_type" }, { status: 400 });
    }

    await trackAnalytics({
      type: body.type,
      metadata: body.metadata,
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("analytics ingest failed", error);
    return NextResponse.json({ error: "internal_error" }, { status: 500 });
  }
}
