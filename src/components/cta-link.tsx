"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { trackClientEvent } from "@/lib/analytics-client";

/**
 * Internal link that records a `cta_click` before navigation.
 *
 * The landing hero and the footer “see how it works” link use this so a
 * restyle still shows up in the analytics summary. {@link SiteFooter} and
 * {@link HomePage} pass a stable `placement`. The click bubbles from a
 * nested button, so the event fires for pointer and keyboard activation.
 *
 * @param href - App path, or a home URL with a hash.
 * @param placement - Short name stored on the event (`hero_create`, `hero_demo`, `how_it_works`, `seasonal_bonenkai`, `seasonal_friendsgiving`, `seasonal_holiday_party`).
 * @param className - Layout classes for the anchor. The child owns its own look.
 * @param children - Button or plain text.
 * @example
 * ```tsx
 * <CtaLink href="/create" placement="hero_create">Start</CtaLink>
 * ```
 */
export function CtaLink({
  href,
  placement,
  className,
  children,
}: {
  href: string;
  placement:
    | "hero_create"
    | "hero_demo"
    | "how_it_works"
    | "seasonal_bonenkai"
    | "seasonal_friendsgiving"
    | "seasonal_holiday_party";
  className?: string;
  children: ReactNode;
}) {
  return (
    <Link
      href={href}
      className={className}
      data-cta-placement={placement}
      onClick={() => {
        trackClientEvent("cta_click", { placement });
      }}
    >
      {children}
    </Link>
  );
}
