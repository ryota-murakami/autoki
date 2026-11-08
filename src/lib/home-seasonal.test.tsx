import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { HomePage } from "@/components/home-page";
import { I18nProvider } from "@/lib/i18n/provider";

function renderHome(locale: "ja" | "en"): string {
  return renderToStaticMarkup(
    <I18nProvider locale={locale}>
      <HomePage />
    </I18nProvider>,
  );
}

function linkOpeningTag(html: string, placement: string): string {
  const marker = `data-cta-placement="${placement}"`;
  const at = html.indexOf(marker);
  assert.ok(at >= 0, placement);
  return html.slice(html.lastIndexOf("<a ", at), html.indexOf(">", at) + 1);
}

describe("homepage seasonal entry", () => {
  it("shows the 忘年会 card above the generic create button and links the Friday-night guide", () => {
    // Arrange / Act
    const html = renderHome("ja");
    const seasonalAt = html.indexOf('data-cta-placement="seasonal_bonenkai"');
    const createAt = html.indexOf('data-cta-placement="hero_create"');
    const demoAt = html.indexOf('data-cta-placement="hero_demo"');

    // Assert
    assert.match(html, /12月の金曜夜は、もう入っています/);
    assert.match(html, /タップひとつで、誰が空いているか集め始められます。/);
    assert.match(html, /忘年会ではじめる/);
    assert.match(linkOpeningTag(html, "seasonal_bonenkai"), /href="\/tsukaikata\/bonenkai"/);
    assert.match(linkOpeningTag(html, "hero_create"), /href="\/create"/);
    assert.match(html, /無料で始める/);
    assert.match(linkOpeningTag(html, "hero_demo"), /href="\/demo"/);
    assert.match(html, /回答画面を試してみる/);
    assert.ok(seasonalAt >= 0 && createAt > seasonalAt && demoAt > createAt);
  });

  it("shows the holiday-party card on the English homepage without removing Start for free", () => {
    // Arrange / Act
    const html = renderHome("en");
    const seasonalAt = html.indexOf('data-cta-placement="seasonal_holiday_party"');
    const createAt = html.indexOf('data-cta-placement="hero_create"');

    // Assert
    assert.match(html, /Holiday or office party/);
    assert.match(html, /December Friday evenings are already filled in/);
    assert.match(html, /One tap and you start collecting who&#x27;s free\./);
    assert.match(html, /Start with these evenings/);
    assert.match(
      linkOpeningTag(html, "seasonal_holiday_party"),
      /href="\/en\/use-cases\/holiday-party"/,
    );
    assert.match(linkOpeningTag(html, "hero_create"), /href="\/en\/create"/);
    assert.match(html, /Start for free/);
    assert.match(linkOpeningTag(html, "hero_demo"), /href="\/en\/demo"/);
    assert.match(html, /Try the answer screen/);
    assert.equal(html.includes("seasonal_bonenkai"), false);
    assert.equal(html.includes("/tsukaikata/bonenkai"), false);
    assert.ok(seasonalAt >= 0 && createAt > seasonalAt);
  });
});
