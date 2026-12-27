"use client";

import { InternalLink as Link } from "@/components/internal-link";
import type { ReactNode } from "react";
import { trackClientEvent } from "@/lib/analytics-client";

/**
 * Internal link that records a `cta_click` before navigation.
 *
 * The landing hero, the footer “see how it works” link, and the use-case
 * chips use this so a restyle still shows up in the analytics summary.
 * {@link SiteFooter}, {@link HomePage}, and {@link TemplateQuickStart} pass
 * a stable `placement`. A chip also passes `template` so the occasion id
 * is stored on the same event. The click bubbles from a nested button, so
 * the event fires for pointer and keyboard activation.
 *
 * @param href - App path, or a home URL with a hash.
 * @param placement - Short name stored on the event (`hero_create`, `hero_demo`, `how_it_works`, `seasonal_bonenkai`, `seasonal_friendsgiving`, `seasonal_holiday_party`, `template_chip_home`, `template_chip_create`, `answer_done_template`).
 * @param template - Occasion id for a use-case chip. Omitted on the hero buttons.
 * @param eventId - Public id of the event they just answered. Omitted on home and create chips.
 * @param scroll - Pass false to keep the scroll position. Create-form chips do this.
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
  template,
  eventId,
  scroll,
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
    | "seasonal_holiday_party"
    | "seasonal_shinnenkai"
    | "seasonal_new_year_party"
    | "template_chip_home"
    | "template_chip_create"
    | "answer_done_template";
  template?: string;
  /** Set on the post-answer chips so a `[test]` event drops out of the human total. */
  eventId?: string | null;
  scroll?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Link
      href={href}
      className={className}
      scroll={scroll}
      data-cta-placement={placement}
      data-template={template}
      onClick={() => {
        trackClientEvent("cta_click", {
          placement,
          ...(template ? { template } : {}),
          // Home chips have no event. The post-answer card passes the one they answered.
          ...(eventId ? { eventId } : {}),
        });
      }}
    >
      {children}
    </Link>
  );
}
