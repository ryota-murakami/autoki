import { expect, test } from "./fixtures/coverage";
import { ANALYTICS_TYPES, type AnalyticsType } from "../src/lib/analytics-types";

const HUMAN_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const MOBILE_UA =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1";
const BOT_UA = "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)";

/**
 * POST one analytics event as a public visitor.
 *
 * `?internal=1` would store the row as internal and the summary would skip
 * it. These calls omit that flag on purpose so the aggregate can see them.
 * The database is the local E2E file.
 *
 * @param request - Playwright API context.
 * @param body - Ingest body.
 * @param headers - UA, language, and country for this visitor.
 */
async function track(
  request: import("@playwright/test").APIRequestContext,
  body: Record<string, unknown>,
  headers: Record<string, string>,
) {
  const response = await request.post("/api/analytics", {
    headers: {
      "content-type": "application/json",
      "x-forwarded-for": "203.0.113.80",
      ...headers,
    },
    data: body,
  });
  expect(response.status(), JSON.stringify(body.type)).toBe(200);
}

test("summary counts every analytics type, a burst, a bot, and a mobile landing", async ({
  request,
}) => {
  // Arrange — one human row per allowlisted type, with the metadata the counters read
  const human = {
    "user-agent": HUMAN_UA,
    "accept-language": "ja-JP,ja;q=0.9",
    "x-vercel-ip-country": "JP",
  };
  const metadataByType: Record<AnalyticsType, Record<string, unknown>> = {
    page_view: {
      path: "/blog/e2e-landing",
      ref: "newsletter",
      utmSource: "e2e",
      utmMedium: "email",
      utmCampaign: "matrix",
      referrer: "https://example.com/from",
    },
    page_engage: { path: "/blog/e2e-landing" },
    create_event: { template: "nomikai", maybe_enabled: true, path: "/create" },
    share_open: { path: "/e/e2ePublic01" },
    availability_submit: { path: "/e/e2ePublic01" },
    answer_slot_pick: { path: "/e/e2ePublic01" },
    answer_name_input: { path: "/e/e2ePublic01" },
    answer_submit_invalid: { reason: "name", path: "/e/e2ePublic01" },
    create_title_input: { path: "/create" },
    create_date_pick: { path: "/create" },
    create_time_change: { path: "/create" },
    create_submit_invalid: { reason: "title", path: "/create" },
    create_range_exclude: { excluded_days: 2, path: "/create" },
    best_slot_view: { path: "/e/e2ePublic01/results" },
    demo_view: { path: "/demo" },
    demo_complete: { path: "/demo" },
    cta_click: { placement: "answer", path: "/e/e2ePublic01" },
    language_switch: { from: "ja", to: "ko", path: "/" },
    calendar_add: { type: "google", path: "/e/e2ePublic01/results" },
    event_edit: { path: "/e/e2ePublic01/edit" },
    settings_maybe_toggled: { from: true, to: false, had_existing_maybe: false },
    slot_confirm: { path: "/e/e2ePublic01/results" },
    confirm_share_copy: { path: "/e/e2ePublic01/results" },
    share_click: { eventId: "e2ePublic01", placement: "results", channel: "copy" },
    recreate_hint_view: { path: "/create" },
    recreate_hint_edit: { path: "/create" },
    recreate_confirm_view: { path: "/create" },
    recreate_confirm_edit: { path: "/create" },
    recreate_confirm_new: { path: "/create" },
    create_draft_restored: { path: "/create" },
  };

  // Act
  for (const type of ANALYTICS_TYPES) {
    await track(
      request,
      {
        type,
        visitorId: "e2e-matrix-human",
        metadata: metadataByType[type] ?? { path: "/" },
      },
      human,
    );
  }
  await track(
    request,
    {
      type: "calendar_add",
      visitorId: "e2e-matrix-human",
      metadata: { type: "ics", path: "/e/e2ePublic01/results" },
    },
    human,
  );
  await track(
    request,
    {
      type: "create_event",
      visitorId: "e2e-matrix-human",
      metadata: { template: "", maybe_enabled: false, path: "/create" },
    },
    human,
  );
  await track(
    request,
    {
      type: "page_view",
      visitorId: "e2e-matrix-mobile",
      metadata: { path: "/en/create", ref: "producthunt" },
    },
    {
      "user-agent": MOBILE_UA,
      "accept-language": "en-US,en;q=0.8",
      "x-vercel-ip-country": "US",
    },
  );
  await track(
    request,
    { type: "page_view", visitorId: "e2e-matrix-bot", metadata: { path: "/" } },
    { "user-agent": BOT_UA, "x-vercel-ip-country": "XX" },
  );

  // Eight bare visitors on one path inside the same minute. The summary
  // should set them aside as suspected automation.
  for (let index = 0; index < 8; index += 1) {
    await track(
      request,
      {
        type: "page_view",
        visitorId: `e2e-burst-${index}-00000000`,
        metadata: { path: "/hikaku" },
      },
      {
        "user-agent": HUMAN_UA,
        "accept-language": "ko-KR,ko;q=0.9",
        "x-vercel-ip-country": ["KR", "JP", "US", "TW", "DE", "FR", "GB", "AU"][index]!,
      },
    );
  }

  const summary = await request.get(
    "/api/analytics/summary?key=e2e-analytics-key&tz=Asia/Tokyo&from=2026-01-01&to=2026-12-31",
    { headers: { authorization: "Bearer e2e-analytics-key" } },
  );
  const included = await request.get(
    "/api/analytics/summary?key=e2e-analytics-key&tz=Not/AZone&includeSuspected=1",
  );

  // Assert
  expect(summary.status()).toBe(200);
  const body = (await summary.json()) as {
    totals: {
      pageViews: number;
      eventsCreated: number;
      createRangeExcludes: number;
      bots: number;
      suspectedAutomated: number;
      calendarAdds: number;
      ctaClicks: number;
      shareClicks: number;
      maybeEnabled: number;
      maybeDisabled: number;
    };
    range: { tz: string };
    createsByTemplate: Array<{ template: string }>;
  };
  expect(body.range.tz).toBe("Asia/Tokyo");
  expect(body.totals.bots).toBeGreaterThanOrEqual(1);
  expect(body.totals.suspectedAutomated).toBeGreaterThanOrEqual(8);
  expect(body.totals.eventsCreated).toBeGreaterThanOrEqual(2);
  expect(body.totals.createRangeExcludes).toBeGreaterThanOrEqual(1);
  expect(body.totals.calendarAdds).toBeGreaterThanOrEqual(2);
  expect(body.totals.ctaClicks).toBeGreaterThanOrEqual(1);
  expect(body.totals.shareClicks).toBeGreaterThanOrEqual(1);
  expect(body.totals.maybeEnabled).toBeGreaterThanOrEqual(1);
  expect(body.totals.maybeDisabled).toBeGreaterThanOrEqual(1);
  expect(body.createsByTemplate.length).toBeGreaterThan(0);
  expect(included.status()).toBe(200);
  expect(((await included.json()) as { range: { tz: string } }).range.tz).toBe("UTC");
});
