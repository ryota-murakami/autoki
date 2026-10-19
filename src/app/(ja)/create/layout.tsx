import type { Metadata } from "next";
import { pageSocial } from "@/lib/seo";

const title = "イベント作成 — 日程調整・タイムゾーン調整";
const description =
  "候補日時を設定して共有リンクを発行。時差のある海外ミーティングの日程調整に。Timezone meeting scheduler — create an event.";

export const metadata: Metadata = {
  title,
  description,
  ...pageSocial("ja", {
    title: "イベント作成 | あうとき",
    description: "候補日時を設定して共有リンクを発行。タイムゾーン対応の日程調整。",
    path: "/create",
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
