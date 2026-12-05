import type { Metadata } from "next";
import { DemoExperience } from "@/components/demo-experience";
import { pageSocial } from "@/lib/seo";

const title = "回答画面を試す";
const description =
  "サンプルの忘年会で、招待された人と同じ回答画面を試せます。送信するとヒートマップとおすすめの時間帯がすぐ見られます。保存されません。";

export const metadata: Metadata = {
  title,
  description,
  ...pageSocial("ja", {
    title: "回答画面を試す | あうとき",
    description,
    path: "/ja/demo",
  }),
};

/** Japanese answer-screen demo. Nothing on this route writes an event. */
export default function DemoPage() {
  return <DemoExperience />;
}
