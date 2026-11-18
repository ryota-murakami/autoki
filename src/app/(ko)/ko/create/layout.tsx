import type { Metadata } from "next";
import { pageSocial } from "@/lib/seo";

const title = "이벤트 만들기 — 빈 시간 모으기";
const description =
  "날짜를 몇 개 넣고 링크를 공유하세요. 각자 되는 시간을 표시합니다. 같은 시간대에서도, 시차가 있어도 됩니다.";

export const metadata: Metadata = {
  title,
  description,
  ...pageSocial("ko", {
    title: "이벤트 만들기 | Autoki",
    description,
    path: "/ko/create",
  }),
};

/** Korean create-route metadata. The form itself is the shared client page. */
export default function KoreanCreateLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
