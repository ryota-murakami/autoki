import type { Metadata } from "next";
import { pageSocial } from "@/lib/seo";

const title = "Create an event — timezone scheduling";
const description =
  "Add a few times that might work and get a link to share. Everyone answers in their own time zone. Free, no account.";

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
