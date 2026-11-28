import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { PathnameContext } from "next/dist/shared/lib/hooks-client-context.shared-runtime";
import { createPath } from "@/lib/i18n/paths";
import { I18nProvider, useI18n } from "@/lib/i18n/provider";
import type { Locale } from "@/lib/i18n/messages";

/**
 * Renders the locale the provider actually chose, plus the create link it would open.
 */
function Probe() {
  const { locale, t } = useI18n();
  return (
    <a href={createPath(locale)} data-locale={locale}>
      {t.nav.create}
    </a>
  );
}

function render(locale: Locale, pathname: string | null, node: ReactNode = <Probe />): string {
  const tree = <I18nProvider locale={locale}>{node}</I18nProvider>;
  if (pathname === null) return renderToStaticMarkup(tree);
  return renderToStaticMarkup(
    <PathnameContext.Provider value={pathname}>{tree}</PathnameContext.Provider>,
  );
}

describe("URL locale", () => {
  it("shows Japanese on / when the layout locale is still Korean", () => {
    // Arrange — the shell still says ko, the address bar is the Japanese home
    const pathname = "/";

    // Act
    const html = render("ko", pathname);

    // Assert — copy and the create link follow the URL
    assert.match(html, /data-locale="ja"/);
    assert.match(html, /href="\/create"/);
    assert.match(html, /イベントを作成/);
    assert.equal(html.includes("이벤트 만들기"), false);
    assert.equal(html.includes('href="/ko/create"'), false);
  });

  it("shows Japanese on /create when the layout locale is still Korean", () => {
    // Arrange
    const pathname = "/create";

    // Act
    const html = render("ko", pathname);

    // Assert — the header create link must not send this page back to /ko/create
    assert.match(html, /data-locale="ja"/);
    assert.match(html, /href="\/create"/);
    assert.equal(html.includes('href="/ko/create"'), false);
  });

  it("shows Korean on /ko when the layout locale is still Japanese", () => {
    // Arrange — an explicit /ko stays Korean even if the previous layout was ja
    const pathname = "/ko";

    // Act
    const html = render("ja", pathname);

    // Assert
    assert.match(html, /data-locale="ko"/);
    assert.match(html, /href="\/ko\/create"/);
    assert.match(html, /이벤트 만들기/);
  });

  it("shows English on /en/create when the layout locale is still Japanese", () => {
    // Arrange
    const pathname = "/en/create";

    // Act
    const html = render("ja", pathname);

    // Assert
    assert.match(html, /data-locale="en"/);
    assert.match(html, /href="\/en\/create"/);
    assert.match(html, /Create event/);
  });

  it("keeps the layout locale when the router has no pathname", () => {
    // Arrange — renderToStaticMarkup callers pass the locale and no router
    const pathname = null;

    // Act
    const html = render("en", pathname);

    // Assert
    assert.match(html, /data-locale="en"/);
    assert.match(html, /href="\/en\/create"/);
  });
});
