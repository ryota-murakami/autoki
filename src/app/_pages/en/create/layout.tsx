import type { Metadata } from "next";
import { pageSocial } from "@/lib/seo";

const title = "Create an event — collect free times";
const description =
  "Add a few dates and share a link. Everyone marks when they're free. Works in one time zone, and across time zones too.";

export const metadata: Metadata = {
  title,
  description,
  ...pageSocial("en", {
    title: "Create an event | Autoki",
    description,
    path: "/en/create",
  }),
};

/** English create-route metadata. The form itself is the shared client page. */
export default function EnglishCreateLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
