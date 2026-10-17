import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "イベント作成 — 日程調整・タイムゾーン調整",
  description:
    "候補日時を設定して共有リンクを発行。時差のある海外ミーティングの日程調整に。Timezone meeting scheduler — create an event.",
  alternates: {
    canonical: "/create",
    languages: {
      ja: "/create",
      en: "/create",
      "x-default": "/create",
    },
  },
  openGraph: {
    title: "イベント作成 | あうとき",
    description: "候補日時を設定して共有リンクを発行。タイムゾーン対応の日程調整。",
    url: "/create",
  },
};

/** Create-route metadata wrapper; the form itself stays a client page. */
export default function CreateLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
