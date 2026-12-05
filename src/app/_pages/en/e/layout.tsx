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
 * English event pages stay `noindex`. The same event is also at `/e/:id`.
 */
export default function EnglishEventLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
