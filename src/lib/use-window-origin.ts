import { useSyncExternalStore } from "react";

/**
 * Browser origin after hydration; empty on the server so markup matches.
 *
 * Used by created/results copy fields. Subscribe is a no-op because the
 * origin does not change for the life of the page.
 *
 * @returns `window.location.origin` on the client, otherwise `""`.
 */
export function useWindowOrigin(): string {
  return useSyncExternalStore(
    () => () => {},
    () => window.location.origin,
    () => "",
  );
}
