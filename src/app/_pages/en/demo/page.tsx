import type { Metadata } from "next";
import { DemoExperience } from "@/components/demo-experience";
import { pageSocial } from "@/lib/seo";

const title = "Try the answer screen";
const description =
  "Mark times on a sample team dinner — the same screen guests see. Submit to see the heatmap and best times, including your answer. Nothing is saved.";

export const metadata: Metadata = {
  title,
  description,
  ...pageSocial("en", {
    title: "Try the answer screen | Autoki",
    description,
    path: "/en/demo",
  }),
};

/** English answer-screen demo. Nothing on this route writes an event. */
export default function EnglishDemoPage() {
  return <DemoExperience />;
}
