"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  createContext,
  useContext,
  useMemo,
  useSyncExternalStore,
  type ComponentProps,
  type ReactNode,
} from "react";
import { carryInternalFlag } from "@/lib/i18n/paths";

const InternalQueryContext = createContext("");

function subscribeToLocation(onStoreChange: () => void): () => void {
  window.addEventListener("popstate", onStoreChange);
  return () => window.removeEventListener("popstate", onStoreChange);
}

function readLocationSearch(): string {
  return window.location.search.replace(/^\?/, "");
}

/** Server HTML has no visitor query. The client snapshot fills it in after hydration. */
function readServerSearch(): string {
  return "";
}

/**
 * Page query that in-app links copy `internal` from.
 *
 * {@link SiteFrame} wraps the document in this. The server snapshot is empty
 * so the HTML matches. After hydration the client snapshot reads
 * `window.location.search`, which is how `?internal=1` reaches links that
 * were rendered without `useSearchParams`. {@link usePathname} re-reads that
 * query after an App Router navigation.
 *
 * @param children - Header, main, and the footer.
 * @example
 * ```tsx
 * <InternalQueryProvider><SiteHeader /></InternalQueryProvider>
 * ```
 */
export function InternalQueryProvider({ children }: { children: ReactNode }) {
  // A client transition changes the path. That re-render reads the next query.
  usePathname();
  const search = useSyncExternalStore(
    subscribeToLocation,
    readLocationSearch,
    readServerSearch,
  );

  return <InternalQueryContext.Provider value={search}>{children}</InternalQueryContext.Provider>;
}

/**
 * Next.js link that keeps `internal=1` or `internal=0` on in-app navigation.
 *
 * Home chips, the header, and the created page use this. Share URLs a person
 * copies are built by {@link eventShareUrl} and must not go through here.
 * An href that already has `internal` is left as written.
 *
 * @param href - App path. Object hrefs are passed through unchanged.
 * @example
 * ```tsx
 * <InternalLink href="/create">Create</InternalLink>
 * ```
 */
export function InternalLink({ href, ...props }: ComponentProps<typeof Link>) {
  const search = useContext(InternalQueryContext);
  const current = useMemo(() => new URLSearchParams(search), [search]);
  const nextHref = typeof href === "string" ? carryInternalFlag(href, current) : href;
  return <Link href={nextHref} {...props} />;
}
