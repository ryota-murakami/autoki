import { readFileSync } from "node:fs";
import path from "node:path";

import { expect, test as base } from "@playwright/test";

import {
  type PageObservation,
  type RegressionRow,
  observeUrl,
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

function documentHead(observation: PageObservation) {
  return {
    finalStatus: observation.finalStatus,
    lang: observation.lang,
    title: observation.title,
    description: observation.description,
    canonical: observation.canonical,
    hreflang: observation.hreflang,
  };
}

/** Fails when a before/after pair is not identical and not on the allowlist. */
export function registerRegressionAllowlist(): void {
  test("pre-migration pages match except the language arrival and /ja", () => {
    // Assert — an unexpected pair fails with the path and both observations
    const unexpected = regressionRows
      .filter((row) => regressionReason(row) === "unexpected")
      .map((row) => ({ id: row.id, before: row.before, after: row.after }));
    // A redirect may differ only by landing on the page a direct GET already recorded.
    const wrongHead = regressionRows
      .filter((row) => {
        const reason = regressionReason(row);
        return reason !== null && reason !== "unexpected";
      })
      .filter((row) => {
        const landed = regressionRows.find(
          (other) =>
            other.variant === row.variant && (other.path.split("?")[0] ?? other.path) === row.after.finalPath,
        );
        return !landed || JSON.stringify(documentHead(landed.after)) !== JSON.stringify(documentHead(row.after));
      })
      .map((row) => row.id);
    expect(unexpected).toEqual([]);
    expect(wrongHead).toEqual([]);
  });
}
