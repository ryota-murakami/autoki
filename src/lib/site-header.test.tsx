import assert from "node:assert/strict";
import { describe, it, vi } from "vitest";
import { type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";

const path = vi.hoisted(() => ({ current: "/en" }));

vi.mock("next/navigation", async () => {
  const actual = await vi.importActual<typeof import("next/navigation")>("next/navigation");
  return {
    ...actual,
    usePathname: () => path.current,
    useSearchParams: () => new URLSearchParams(),
    useRouter: () => ({
      replace: () => undefined,
      push: () => undefined,
      refresh: () => undefined,
    }),
  };
});

import { SiteHeader } from "@/components/site-header";
import { I18nProvider } from "@/lib/i18n/provider";

function render(locale: "ja" | "en" | "ko", node: ReactNode): string {
  return renderToStaticMarkup(<I18nProvider locale={locale}>{node}</I18nProvider>);
}

describe("site header", () => {
  it("prints the full English time-difference label and keeps the language switch", () => {
    // Arrange / Act
    path.current = "/en";
    const html = render("en", <SiteHeader blogPosts={[]} />);

    // Assert — the phone header used to cut this to Time diff
    assert.match(html, />Time difference</);
    assert.equal(html.includes("Time diff<"), false);
    assert.match(html, />JA</);
    assert.match(html, />EN</);
    assert.match(html, />KO</);
  });

  it("keeps the short Japanese and Korean labels on a phone", () => {
    // Arrange / Act
    path.current = "/";
    const ja = render("ja", <SiteHeader blogPosts={[]} />);
    path.current = "/ko";
    const ko = render("ko", <SiteHeader blogPosts={[]} />);

    // Assert
    assert.match(ja, />時差</);
    assert.match(ko, />시차</);
    assert.match(ja, />JA</);
    assert.match(ko, />KO</);
  });
});
