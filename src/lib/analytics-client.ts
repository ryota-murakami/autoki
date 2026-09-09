"use client";

import type { AnalyticsType } from "@/lib/analytics";

/** POST analytics event from browser without blocking UI. @example trackClientEvent("page_view", { path: "/" }) */
export function trackClientEvent(
  type: AnalyticsType,
  metadata?: Record<string, unknown>,
): void {
  fetch("/api/analytics", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ type, metadata }),
    keepalive: true,
  }).catch(() => undefined);
}

/** Track page view once on mount. @example usePageView("/", { section: "landing" }) */
export function usePageView(path: string, metadata?: Record<string, unknown>): void {
  if (typeof window === "undefined") return;
  trackClientEvent("page_view", { path, ...metadata });
}
