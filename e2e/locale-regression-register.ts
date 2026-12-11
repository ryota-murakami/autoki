import { readFileSync } from "node:fs";
import path from "node:path";

import { expect, test as base } from "@playwright/test";

import {
  type PageObservation,
  type RegressionRow,
  observeUrl,
  redirectHeadsDisagree,
  regressionReason,
} from "./locale-regression";

/**
 * HTTP snapshot tests do not open a page.
 *
 * The coverage fixture always starts Chromium. These checks only read
 * status, URL, and the document head, so they use the plain test and the
 * same per-worker port as the browser specs.
 */
export const test = base.extend({
  baseURL: async ({}, run, testInfo) => {
    const origin = Number(process.env.E2E_PORT ?? "43123");
    await run(`http://localhost:${origin + testInfo.parallelIndex}`);
  },
});

/** Same split as the stay files, so a shard's slice contains both. */
export const REGRESSION_PARTS = 4;

export const regressionRows = JSON.parse(
  readFileSync(path.join(process.cwd(), "e2e/fixtures/locale-regression.json"), "utf8"),
) as RegressionRow[];

/**
 * Snapshot rows for one shard file.
 *
 * @param part - 0, 1, 2, or 3.
 * @returns Every fourth row, starting at `part`.
 */
export function regressionPart(part: number): RegressionRow[] {
  return regressionRows.filter((_, index) => index % REGRESSION_PARTS === part);
}

/**
 * One HTTP test per snapshot row.
 *
 * @param selected - Rows from {@link regressionPart}.
 */
export function registerRegressionTests(selected: readonly RegressionRow[]): void {
  for (const row of selected) {
    test(`${row.id} matches the post-migration snapshot`, async ({ request }) => {
      // Act
      const live = await observeUrl(
        async (url, headers) => {
          const response = await request.get(url, { headers, maxRedirects: 0 });
          return {
            status: response.status(),
            location: response.headers().location ?? null,
            body: await response.text(),
            url: response.url(),
          };
        },
        row.path,
        row.headers,
      );

      // Assert
      const expected: PageObservation = row.after;
      expect(live).toEqual(expected);
    });
  }
}

/** Fails when a before/after pair is not identical and not on the allowlist. */
export function registerRegressionAllowlist(): void {
  test("pre-migration pages match except the language arrival and /ja", () => {
    // Assert — an unexpected pair fails with the path and both observations
    const unexpected = regressionRows
      .filter((row) => regressionReason(row) === "unexpected")
      .map((row) => ({ id: row.id, before: row.before, after: row.after }));
    expect(unexpected).toEqual([]);
    expect(redirectHeadsDisagree(regressionRows)).toEqual([]);

    const home = regressionRows.find((row) => row.variant === "al-en" && row.path.startsWith("/?"));
    const ja = regressionRows.find((row) => row.variant === "al-en" && row.path.startsWith("/ja?"));
    const create = regressionRows.find((row) => row.variant === "al-en" && row.path.startsWith("/ja/create?"));
    if (!home || !ja || !create) throw new Error("snapshot is missing the English arrival rows");
    const japaneseLang = structuredClone(home);
    japaneseLang.after = { ...japaneseLang.after, lang: "ja" };
    const wrongCanonical = structuredClone(home);
    wrongCanonical.after = { ...wrongCanonical.after, canonical: "/" };
    const stoppedJa = structuredClone(ja);
    stoppedJa.after = { ...stoppedJa.after, finalPath: "/", lang: "ja", canonical: "/" };
    const createMoved = structuredClone(create);
    createMoved.after = { ...createMoved.after, finalPath: "/en/create", lang: "en", canonical: "/en/create" };
    // A 307 with the wrong head, /ja that stops on /, or /ja/create that leaves /create.
    expect(regressionReason(japaneseLang)).toBe("unexpected");
    expect(regressionReason(wrongCanonical)).toBe("unexpected");
    expect(regressionReason(stoppedJa)).toBe("unexpected");
    expect(regressionReason(createMoved)).toBe("unexpected");

    const event = regressionRows.find((row) => row.variant === "cookie-ja" && row.path.startsWith("/ko/e/"));
    if (!event) throw new Error("snapshot is missing the Korean event cookie row");
    const wrongEvent = structuredClone(event);
    wrongEvent.after = {
      ...wrongEvent.after,
      finalPath: "/en/e/e2eFixEvt01",
      lang: "en",
      canonical: "/en/e/e2eFixEvt01",
    };
    // A saved ja cookie on /ko/e must land on /e, not on English and not on the Korean URL.
    expect(regressionReason(event)).toBe("event page follows the saved language");
    expect(regressionReason(wrongEvent)).toBe("unexpected");
  });
}
