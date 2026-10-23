"use client";

import { useEffect } from "react";
import type { AnalyticsType } from "@/lib/analytics-types";
import {
  pageViewDeduper,
  REF_COOKIE_NAME,
  REF_STORAGE_KEY,
  referrerHost,
  resolveVisitRef,
  sanitizePath,
  sanitizeUtm,
  sanitizeVisitorId,
  UTM_STORAGE_KEY,
  utmFromSearchParams,
  VISITOR_COOKIE_NAME,
  VISITOR_STORAGE_KEY,
  type UtmFields,
} from "@/lib/analytics-shared";

/**
 * Read or mint an anonymous first-party visitor id (localStorage + cookie).
 *
 * Triggered on every client analytics call. The id is random, not derived
 * from IP/UA/email, and is sent with events so `/api/analytics/summary`
 * can count unique visitors.
 *
 * @returns A {@link sanitizeVisitorId}-valid id, or null if crypto is unavailable.
 * @example
 * ```ts
 * const id = getOrCreateVisitorId();
 * ```
 */
export function getOrCreateVisitorId(): string | null {
  if (typeof window === "undefined") return null;

  try {
    const stored =
      sanitizeVisitorId(window.localStorage.getItem(VISITOR_STORAGE_KEY)) ??
      sanitizeVisitorId(readCookie(VISITOR_COOKIE_NAME));
    if (stored) {
      persistVisitorId(stored);
      return stored;
    }

    const created = window.crypto.randomUUID();
    persistVisitorId(created);
    return created;
  } catch {
    try {
      return window.crypto.randomUUID();
    } catch {
      return null;
    }
  }
}

/**
 * POST an analytics event from the browser without blocking the UI.
 *
 * `page_view` is short-window deduped via {@link pageViewDeduper} so
 * re-renders, effect dependency churn, and Strict Mode remounts record
 * one row per real navigation.
 *
 * @param type - Event name from {@link AnalyticsType}.
 * @param metadata - Optional path and extra fields (no PII).
 * @example
 * ```ts
 * trackClientEvent("page_view", { path: "/" });
 * ```
 */
export function trackClientEvent(
  type: AnalyticsType,
  metadata?: Record<string, unknown>,
): void {
  if (typeof window === "undefined") return;

  const path =
    sanitizePath(metadata?.path) ?? sanitizePath(window.location.pathname);
  // Persist before dedupe so a dropped remount still keeps the launch ref.
  const ref = rememberVisitRef();
  if (type === "page_view") {
    if (!path || !pageViewDeduper.shouldRecord(path)) return;
  }

  const visitorId = getOrCreateVisitorId();
  const host = referrerHost(document.referrer, window.location.origin);
  const utm = readSessionUtm();

  const body: Record<string, unknown> = {
    type,
    visitorId,
    metadata: {
      ...metadata,
      path: path ?? metadata?.path,
      ...(utm?.source ? { utmSource: utm.source } : {}),
      ...(utm?.medium ? { utmMedium: utm.medium } : {}),
      ...(utm?.campaign ? { utmCampaign: utm.campaign } : {}),
      ...(ref ? { ref } : {}),
    },
  };
  if (host) {
    (body.metadata as Record<string, unknown>).referrer = `https://${host}`;
  }

  fetch("/api/analytics", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    keepalive: true,
  }).catch(() => undefined);
}

/**
 * Track a page view once when `path` changes (safe hook; does not fire on render).
 *
 * Prefer {@link PageViewTracker} in the root layout. This hook exists so
 * callers never accidentally record on every render the way the old
 * render-time helper did.
 *
 * @param path - Pathname to record.
 * @param metadata - Extra fields merged into the event.
 * @example
 * ```ts
 * usePageView("/create");
 * ```
 */
export function usePageView(
  path: string,
  metadata?: Record<string, unknown>,
): void {
  useEffect(() => {
    trackClientEvent("page_view", { path, ...metadata });
    // metadata is intentionally omitted so inline objects cannot re-fire.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- path is the navigation key
  }, [path]);
}

/**
 * Keep the landing URL's UTM tags for later page views in this tab.
 *
 * Called from {@link trackClientEvent}. A later navigation without query
 * params still attributes the session.
 *
 * @returns Sanitized tags, or null for a direct visit.
 */
function readSessionUtm(): UtmFields | null {
  try {
    const fromUrl = utmFromSearchParams(new URLSearchParams(window.location.search));
    if (fromUrl) {
      window.sessionStorage.setItem(UTM_STORAGE_KEY, JSON.stringify(fromUrl));
      return fromUrl;
    }
    const raw = window.sessionStorage.getItem(UTM_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { source?: unknown; medium?: unknown; campaign?: unknown };
    const stored = {
      source: sanitizeUtm(parsed.source),
      medium: sanitizeUtm(parsed.medium),
      campaign: sanitizeUtm(parsed.campaign),
    };
    if (!stored.source && !stored.medium && !stored.campaign) return null;
    return stored;
  } catch {
    return null;
  }
}

/**
 * Remember `?ref=` or a Product Hunt referrer for this tab.
 *
 * {@link trackClientEvent} calls this on every event. The value is also
 * written to a session cookie so a later create/submit request can store
 * the same ref without the query still being on the URL.
 *
 * @returns The ref for this visit, or null for ordinary traffic.
 * @example
 * ```ts
 * rememberVisitRef();
 * ```
 */
export function rememberVisitRef(): string | null {
  if (typeof window === "undefined") return null;

  try {
    const fromUrl = new URLSearchParams(window.location.search).get("ref");
    const fromReferrer = referrerHost(document.referrer, window.location.origin);
    const stored = window.sessionStorage.getItem(REF_STORAGE_KEY);
    const ref = resolveVisitRef([fromUrl, stored], fromReferrer);
    if (!ref) return null;
    window.sessionStorage.setItem(REF_STORAGE_KEY, ref);
    const secure = window.location.protocol === "https:" ? "; Secure" : "";
    // Session cookie: a new browser session is not still the launch visit.
    document.cookie = `${REF_COOKIE_NAME}=${ref}; Path=/; SameSite=Lax${secure}`;
    return ref;
  } catch {
    return null;
  }
}

function persistVisitorId(id: string): void {
  window.localStorage.setItem(VISITOR_STORAGE_KEY, id);
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${VISITOR_COOKIE_NAME}=${id}; Path=/; Max-Age=31536000; SameSite=Lax${secure}`;
}

function readCookie(name: string): string | null {
  const parts = document.cookie.split("; ");
  for (const part of parts) {
    if (part.startsWith(`${name}=`)) return part.slice(name.length + 1);
  }
  return null;
}
