"use client";

import { useEffect } from "react";
import { trackClientEvent } from "@/lib/analytics-client";

/** Fire page_view analytics on mount. @example <PageViewTracker path="/create" /> */
export function PageViewTracker({
  path,
  metadata,
}: {
  path: string;
  metadata?: Record<string, unknown>;
}) {
  useEffect(() => {
    trackClientEvent("page_view", { path, ...metadata });
  }, [path, metadata]);

  return null;
}
