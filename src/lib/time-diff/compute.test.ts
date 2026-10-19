import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseCreatePrefill } from "@/lib/create-prefill";
import { pairCopy } from "@/lib/time-diff/copy";
import {
  computePairFacts,
  formatDuration,
  formatUtcOffset,
  offsetMinutes,
} from "@/lib/time-diff/compute";
import { PAIRS, getPair, relatedPairs } from "@/lib/time-diff/pairs";

const WINTER = new Date("2026-01-15T03:00:00Z");
const SUMMER = new Date("2026-07-15T03:00:00Z");

describe("city pair catalog", () => {
  it("publishes 30–60 unique slugs centered on Tokyo", () => {
    // Arrange
    const slugs = PAIRS.map((pair) => pair.slug);
    const tokyo = PAIRS.filter((pair) => pair.a.id === "tokyo");

    // Act / Assert
    assert.equal(new Set(slugs).size, slugs.length);
    assert.ok(slugs.length >= 30 && slugs.length <= 60);
    assert.ok(tokyo.length >= 15);
    assert.ok(slugs.includes("tokyo-new-york"));
    assert.ok(slugs.includes("tokyo-singapore"));
    assert.ok(slugs.includes("london-new-york"));
    assert.equal(getPair("tokyo-new-york")?.b.timeZone, "America/New_York");
    assert.equal(getPair("missing"), undefined);
  });

  it("links a pair to other pages that share a city", () => {
    // Arrange
    const pair = getPair("tokyo-new-york");
    assert.ok(pair);

    // Act
    const related = relatedPairs(pair, 6);

    // Assert
    assert.equal(related.length, 6);
    assert.ok(related.every((item) => item.slug !== "tokyo-new-york"));
    assert.ok(
      related.every(
        (item) =>
          item.a.id === "tokyo" ||
          item.b.id === "tokyo" ||
          item.a.id === "new-york" ||
          item.b.id === "new-york",
      ),
    );
  });
});

describe("DST-aware time difference", () => {
  it("keeps Tokyo 14 hours ahead of New York in January and 13 hours in July", () => {
    // Arrange
    const pair = getPair("tokyo-new-york");
    assert.ok(pair);

    // Act
    const winter = computePairFacts(pair, WINTER);
    const summer = computePairFacts(pair, SUMMER);

    // Assert — NY is behind Tokyo, so the B−A difference is negative
    assert.equal(winter.offsetA, 540);
    assert.equal(winter.offsetB, -300);
    assert.equal(winter.diffMinutes, -840);
    assert.equal(summer.offsetB, -240);
    assert.equal(summer.diffMinutes, -780);
    assert.equal(winter.aObservesDst, false);
    assert.equal(winter.bObservesDst, true);
    assert.equal(winter.core.length, 0);
    assert.ok(winter.practical.length > 0);
  });

  it("names the March New York clock change that shrinks the Tokyo gap from 14 hours to 13", () => {
    // Arrange
    const pair = getPair("tokyo-new-york");
    assert.ok(pair);

    // Act
    const winter = computePairFacts(pair, WINTER);
    const first = winter.changes[0];

    // Assert — 2026-03-08 07:00 UTC is 02:00 EST springing forward
    assert.ok(first);
    assert.equal(first.city, "b");
    assert.equal(first.at.toISOString(), "2026-03-08T07:00:00.000Z");
    assert.equal(first.previousDiffMinutes, -840);
    assert.equal(first.nextDiffMinutes, -780);
    assert.equal(first.previousOffsetMinutes, -300);
    assert.equal(first.nextOffsetMinutes, -240);
  });

  it("shows Seoul level with Tokyo all year and Singapore one hour behind with an 8-hour workday overlap", () => {
    // Arrange
    const seoul = getPair("tokyo-seoul");
    const singapore = getPair("tokyo-singapore");
    assert.ok(seoul && singapore);

    // Act
    const seoulFacts = computePairFacts(seoul, WINTER);
    const singaporeFacts = computePairFacts(singapore, SUMMER);

    // Assert
    assert.equal(seoulFacts.diffMinutes, 0);
    assert.equal(seoulFacts.changes.length, 0);
    assert.equal(seoulFacts.core.length, 1);
    assert.equal(seoulFacts.core[0]?.aStartMinutes, 9 * 60);
    assert.equal(seoulFacts.core[0]?.aEndMinutes, 18 * 60);
    assert.equal(offsetMinutes("Asia/Kolkata", WINTER), 330);
    assert.equal(singaporeFacts.diffMinutes, -60);
    assert.equal(singaporeFacts.changes.length, 0);
    assert.equal(singaporeFacts.core[0]?.aStartMinutes, 10 * 60);
    assert.equal(singaporeFacts.core[0]?.aEndMinutes, 18 * 60);
    assert.equal(singaporeFacts.core[0]?.bStartMinutes, 9 * 60);
    assert.equal(singaporeFacts.core[0]?.bEndMinutes, 17 * 60);
  });

  it("puts Bangalore 3 hours 30 minutes behind Tokyo", () => {
    // Arrange
    const pair = getPair("tokyo-bangalore");
    assert.ok(pair);

    // Act
    const facts = computePairFacts(pair, WINTER);

    // Assert
    assert.equal(facts.diffMinutes, -210);
    assert.equal(formatDuration(210, "ja"), "3時間30分");
    assert.equal(formatUtcOffset(330), "UTC+5:30");
    assert.equal(formatUtcOffset(-300), "UTC−5");
  });

  it("widens Tokyo–Sydney in January (2 hours) and narrows it in July (1 hour)", () => {
    // Arrange
    const pair = getPair("tokyo-sydney");
    assert.ok(pair);

    // Act
    const winter = computePairFacts(pair, WINTER);
    const summer = computePairFacts(pair, SUMMER);

    // Assert — Sydney is ahead of Tokyo
    assert.equal(winter.diffMinutes, 120);
    assert.equal(summer.diffMinutes, 60);
    assert.equal(winter.bObservesDst, true);
  });
});

describe("pair page copy", () => {
  it("writes a different Japanese explanation for New York than for Singapore", () => {
    // Arrange
    const newYork = getPair("tokyo-new-york");
    const singapore = getPair("tokyo-singapore");
    assert.ok(newYork && singapore);

    // Act
    const ny = pairCopy(computePairFacts(newYork, WINTER), "ja");
    const sg = pairCopy(computePairFacts(singapore, WINTER), "ja");

    // Assert
    assert.match(ny.h1, /東京とニューヨークの時差/);
    assert.match(ny.lead, /14時間/);
    assert.match(ny.lead, /金融/);
    assert.match(ny.dstBody, /2026年3月8日/);
    assert.match(ny.meetingBody, /同時に開いていません/);
    assert.match(ny.meetingBody, /東京 07:00–12:00/);
    assert.match(ny.meetingBody, /前日 17:00–22:00/);
    assert.equal(ny.faqs.length, 5);
    assert.match(sg.lead, /1時間/);
    assert.match(sg.lead, /東南アジア/);
    assert.equal(ny.lead === sg.lead, false);
    assert.equal(ny.faqs[0]?.answer === sg.faqs[0]?.answer, false);
    assert.match(ny.description, /Tokyo to New York time difference/);
  });

  it("writes an English title for Tokyo–New York and a meeting line for London–Singapore", () => {
    // Arrange
    const newYork = getPair("tokyo-new-york");
    const londonSingapore = getPair("london-singapore");
    assert.ok(newYork && londonSingapore);

    // Act
    const ny = pairCopy(computePairFacts(newYork, WINTER), "en");
    const meeting = pairCopy(computePairFacts(londonSingapore, WINTER), "en");

    // Assert
    assert.equal(ny.htmlTitle, "Tokyo to New York time difference");
    assert.match(ny.description, /Tokyo to New York time difference/);
    assert.match(ny.h1, /Tokyo to New York time difference/);
    assert.match(meeting.description, /best time for a meeting between London and Singapore/);
    assert.match(
      meeting.faqs.map((faq) => faq.question).join(" "),
      /best time for a meeting between London and Singapore/,
    );
  });

  it("keeps San Francisco distinct from Los Angeles even on the same Pacific clock", () => {
    // Arrange
    const la = getPair("tokyo-los-angeles");
    const sf = getPair("tokyo-san-francisco");
    assert.ok(la && sf);

    // Act
    const laCopy = pairCopy(computePairFacts(la, WINTER), "ja");
    const sfCopy = pairCopy(computePairFacts(sf, WINTER), "ja");

    // Assert — same arithmetic, different city context
    assert.equal(
      computePairFacts(la, WINTER).diffMinutes,
      computePairFacts(sf, WINTER).diffMinutes,
    );
    assert.match(laCopy.lead, /映画/);
    assert.match(sfCopy.lead, /シリコンバレー/);
    assert.equal(laCopy.lead === sfCopy.lead, false);
  });
});

describe("create prefill", () => {
  it("accepts the pair-page query and drops a zone Intl cannot format", () => {
    // Arrange
    const search = "?tz=Asia/Tokyo&with=America/New_York&title=東京%20×%20ニューヨーク";

    // Act
    const parsed = parseCreatePrefill(search);

    // Assert
    assert.equal(parsed.timezone, "Asia/Tokyo");
    assert.equal(parsed.withTimezone, "America/New_York");
    assert.equal(parsed.title, "東京 × ニューヨーク");
    assert.equal(parseCreatePrefill("?tz=Not/AZone").timezone, null);
    assert.equal(parseCreatePrefill("?title=line%0Ainjection").title, "line injection");
  });
});
