import type { Metadata } from "next";
import { pageSocial } from "@/lib/seo";

const title = "イベントを作成 — 空き時間を集めて日程を決める";
const description =
  "候補日を入れて共有リンクを発行。同じタイムゾーンのグループでも、海外メンバーがいても使えます。";

export const metadata: Metadata = {
  title,
  description,
  ...pageSocial("ja", {
    title: "イベントを作成 | あうとき",
    description,
    path: "/ja/create",
  }),
};

/** Create-route metadata wrapper; the form itself stays a client page. */
export default function CreateLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
