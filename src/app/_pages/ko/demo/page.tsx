import type { Metadata } from "next";
import { DemoExperience } from "@/components/demo-experience";
import { pageSocial } from "@/lib/seo";

const title = "답변 화면 체험";
const description =
  "팀 회식 예시에서 시간을 표시해 보세요. 참가자가 보는 화면과 같습니다. 보내면 겹침과 가장 되는 시간이 나오고, 방금 답도 포함됩니다. 저장되지 않습니다.";

export const metadata: Metadata = {
  title,
  description,
  ...pageSocial("ko", {
    title: "답변 화면 체험 | Autoki",
    description,
    path: "/ko/demo",
  }),
};

/** Korean answer-screen demo. Nothing on this route writes an event. */
export default function KoreanDemoPage() {
  return <DemoExperience />;
}
