import assert from "node:assert/strict";
import { describe, it } from "vitest";
import robots from "@/app/robots";
import { GET } from "@/app/llms.txt/route";
import { autokiFact } from "@/lib/alternatives/copy";
import { getMessages } from "@/lib/i18n/messages";
import { publicPageEntries } from "@/lib/public-pages";
import { canonicalRedirectUrl } from "@/lib/www-redirect";
import {
  isPrivateAgentPath,
  pathnameFromSiteUrl,
  renderLlmsTxt,
} from "@/lib/llms-txt";
import { EN_SITE_DESCRIPTION, SITE_DESCRIPTION, getSiteUrl } from "@/lib/site";

const SITE = "https://autoki.app";

describe("/llms.txt", () => {
  it("serves /llms.txt as plain text with status 200", async () => {
    // Act
    const response = GET();
    const body = await response.text();

    // Assert
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("content-type"), "text/plain; charset=utf-8");
    assert.equal(response.headers.get("x-content-type-options"), "nosniff");
    assert.equal(body, renderLlmsTxt(getSiteUrl()));
    assert.equal(body.startsWith("# あうとき (Autoki)\n\n> "), true);
    assert.equal(body.includes(SITE_DESCRIPTION), true);
    assert.equal(body.includes(EN_SITE_DESCRIPTION), true);
    assert.equal(body.endsWith("\n"), true);
  });

  it("lists the sitemap's public pages and no event or API links", () => {
    // Arrange
    const body = renderLlmsTxt(SITE);
    const linked = markdownLinks(body);
    const sitemapUrls = publicPageEntries(SITE, new Date("2026-01-01T00:00:00.000Z")).map(
      (entry) => entry.url,
    );

    // Act
    const privateSitemapUrls = sitemapUrls.filter((url) =>
      isPrivateAgentPath(pathnameFromSiteUrl(SITE, url)),
    );
    const publicSitemapUrls = sitemapUrls.filter(
      (url) => !isPrivateAgentPath(pathnameFromSiteUrl(SITE, url)),
    );

    // Assert
    assert.deepEqual(privateSitemapUrls, []);
    for (const url of publicSitemapUrls) {
      assert.equal(linked.includes(url), true, url);
    }
    for (const url of linked) {
      assert.equal(publicSitemapUrls.includes(url), true, url);
      const path = pathnameFromSiteUrl(SITE, url);
      assert.equal(isPrivateAgentPath(path), false, url);
    }
    assert.equal(new Set(linked).size, linked.length);
    assert.equal(body.includes("/e/"), false);
    assert.equal(body.includes("/api/"), false);
    assert.equal(linked.includes(`${SITE}/create`), true);
    assert.equal(linked.includes(`${SITE}/en`), true);
    assert.equal(linked.includes(`${SITE}/ko`), true);
    assert.equal(linked.includes(`${SITE}/ko/create`), true);
    assert.equal(linked.includes(`${SITE}/ko/demo`), true);
    assert.equal(linked.includes(`${SITE}/demo`), true);
    assert.equal(linked.includes(`${SITE}/tsukaikata/bonenkai`), true);
    assert.equal(linked.includes(`${SITE}/tsukaikata/christmas`), true);
    assert.equal(linked.includes(`${SITE}/tsukaikata/kisei`), true);
    assert.equal(body.includes("クリスマス会"), true);
    assert.equal(body.includes("帰省中の集まり"), true);
    assert.equal(linked.includes(`${SITE}/en/use-cases/holiday-party`), true);
    assert.equal(linked.includes(`${SITE}/ko/use-cases`), true);
    assert.equal(linked.includes(`${SITE}/ko/use-cases/songnyeonhoe`), true);
    assert.equal(linked.includes(`${SITE}/ko/use-cases/hanil`), true);
    assert.equal(body.includes("송년회"), true);
    assert.equal(body.includes("한일 모임"), true);
    assert.equal(linked.includes(`${SITE}/hikaku`), true);
    assert.equal(linked.includes(`${SITE}/hikaku/tonton`), true);
    assert.equal(linked.includes(`${SITE}/hikaku/line-schedule`), true);
    assert.equal(linked.includes(`${SITE}/hikaku/timetree`), true);
    assert.equal(linked.includes(`${SITE}/hikaku/google-forms`), true);
    assert.equal(body.includes("トントン"), true);
    assert.equal(body.includes("LINEスケジュール"), true);
    assert.equal(body.includes("TimeTree"), true);
    assert.equal(body.includes("Google フォーム"), true);
    assert.equal(linked.includes(`${SITE}/en/alternatives`), true);
    assert.equal(linked.includes(`${SITE}/en/alternatives/whenisgood`), true);
    assert.equal(linked.includes(`${SITE}/ko/alternatives`), true);
    assert.equal(linked.includes(`${SITE}/ko/alternatives/when2meet`), true);
    assert.equal(body.includes("그룹 일정 도구 비교"), true);
    assert.equal(body.includes("WhenIsGood"), true);
    assert.equal(linked.includes(`${SITE}/blog`), true);
    assert.equal(linked.includes(`${SITE}/en/blog`), true);
    assert.equal(body.includes("## Optional\n"), true);
  });

  it("does not treat English marketing paths as private event URLs", () => {
    // Assert
    assert.equal(isPrivateAgentPath("/e/abc"), true);
    assert.equal(isPrivateAgentPath("/e/abc/results"), true);
    assert.equal(isPrivateAgentPath("/en/e/abc"), true);
    assert.equal(isPrivateAgentPath("/ko/e/abc"), true);
    assert.equal(isPrivateAgentPath("/ko"), false);
    assert.equal(isPrivateAgentPath("/ko/create"), false);
    assert.equal(isPrivateAgentPath("/api/events"), true);
    assert.equal(isPrivateAgentPath("/create"), false);
    assert.equal(isPrivateAgentPath("/en"), false);
    assert.equal(isPrivateAgentPath("/en/create"), false);
    assert.equal(isPrivateAgentPath("/en/use-cases"), false);
    assert.equal(isPrivateAgentPath("/ko/use-cases"), false);
    assert.equal(isPrivateAgentPath("/ko/use-cases/songnyeonhoe"), false);
    assert.equal(isPrivateAgentPath("/en/alternatives"), false);
    assert.equal(isPrivateAgentPath("/ko/alternatives"), false);
    assert.equal(isPrivateAgentPath("/ko/alternatives/when2meet"), false);
    assert.equal(isPrivateAgentPath("/events"), false);
  });

  it("quotes the product facts already on the site", () => {
    // Arrange
    const body = renderLlmsTxt(SITE);
    const ja = getMessages("ja");
    const en = getMessages("en");

    // Assert
    assert.equal(body.includes(autokiFact("ja").create), true);
    assert.equal(body.includes(autokiFact("en").create), true);
    assert.equal(body.includes(autokiFact("ja").after), true);
    assert.equal(body.includes(autokiFact("en").after), true);
    assert.equal(body.includes("回答にアカウント"), true);
    assert.equal(body.includes("Account to answer"), true);
    assert.equal(body.includes(ja.create.form.intentFixed), true);
    assert.equal(body.includes(en.create.form.dateModeRange), true);
    assert.equal(body.includes(ja.demo.savedNote), true);
    assert.equal(body.includes(en.demo.savedNote), true);
    assert.equal(body.includes(ja.create.edit.subtitle), true);
    assert.equal(body.includes("30分"), true);
    assert.equal(body.includes("120 min"), true);
  });

  it("does not redirect or disallow /llms.txt", () => {
    // Arrange
    const rules = robots().rules;
    assert.ok(rules);
    assert.equal(Array.isArray(rules), false);
    if (Array.isArray(rules) || !rules) return;
    const allow = Array.isArray(rules.allow) ? rules.allow : [rules.allow];
    const disallow = Array.isArray(rules.disallow) ? rules.disallow : [rules.disallow];

    // Act
    const canonical = canonicalRedirectUrl(
      "autoki.app",
      new URL("https://autoki.app/llms.txt"),
      { vercelEnv: "production" },
    );
    const www = canonicalRedirectUrl(
      "www.autoki.app",
      new URL("https://www.autoki.app/llms.txt"),
      { vercelEnv: "production" },
    );

    // Assert
    assert.equal(allow.includes("/llms.txt"), true);
    assert.equal(disallow.includes("/llms.txt"), false);
    assert.equal(canonical, null);
    assert.equal(www?.toString(), "https://autoki.app/llms.txt");
  });

  it("keeps a same-origin path and drops a different origin", () => {
    // Act / Assert
    assert.equal(pathnameFromSiteUrl("https://autoki.app", "https://example.com/create"), "");
    assert.equal(pathnameFromSiteUrl("https://autoki.app/", "https://autoki.app"), "/");
    assert.equal(pathnameFromSiteUrl("https://autoki.app", "https://autoki.app/create?x=1#y"), "/create");
  });
});

function markdownLinks(body: string): string[] {
  return [...body.matchAll(/\]\(([^)\s]+)\)/g)].map((match) => match[1] ?? "");
}
