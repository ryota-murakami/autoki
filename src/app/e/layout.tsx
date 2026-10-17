import type { Metadata } from "next";

export const metadata: Metadata = {
  robots: {
    index: false,
    follow: false,
    nocache: true,
    googleBot: { index: false, follow: false, noimageindex: true },
  },
};

/**
 * All `/e/*` event pages are user content and must stay `noindex`.
 *
 * Child routes still set a meaningful OG title from the event name.
 */
export default function EventLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
