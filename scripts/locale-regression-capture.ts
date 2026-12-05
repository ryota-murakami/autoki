/**
 * Capture the public-page snapshot the regression spec locks.
 *
 * Run while the pre-migration server and the current server are both up.
 * Writes `e2e/fixtures/locale-regression.json`. Unexpected diffs are printed
 * and the process exits 1 so they are not committed by accident.
 *
 * BEFORE=http://localhost:43991 AFTER=http://localhost:43123 npx tsx scripts/locale-regression-capture.ts
 */
import { writeFileSync } from "node:fs";
import path from "node:path";

import { BASELINE_EVENT_ID } from "../e2e/fixtures/baseline";
import { type RegressionRow, observeUrl, redirectHeadsDisagree, regressionReason } from "../e2e/locale-regression";

const beforeOrigin = process.env.BEFORE ?? "http://localhost:43991";
const afterOrigin = process.env.AFTER ?? "http://localhost:43123";

function assertLoopback(origin: string): void {
  const hostname = new URL(origin).hostname;
  // Cookie and Accept-Language must not be sent at a host this script was pointed at.
  // Node reports http://[::1] as hostname "[::1]". Some runtimes report "::1".
  if (hostname !== "localhost" && hostname !== "127.0.0.1" && hostname !== "::1" && hostname !== "[::1]") {
    throw new Error(`refused non-loopback origin ${origin}`);
  }
}

const variants: { id: string; headers: Record<string, string> }[] = [
  { id: "default", headers: {} },
  { id: "al-ja", headers: { "Accept-Language": "ja-JP,ja;q=0.9" } },
  { id: "al-en", headers: { "Accept-Language": "en-US,en;q=0.9" } },
  { id: "al-ko", headers: { "Accept-Language": "ko-KR,ko;q=0.9" } },
  { id: "al-fr", headers: { "Accept-Language": "fr-FR,fr;q=0.9" } },
  { id: "al-zh", headers: { "Accept-Language": "zh-CN,zh;q=0.9" } },
  { id: "al-star", headers: { "Accept-Language": "*,en;q=0.5" } },
  {
    id: "cookie-ja",
    headers: { Cookie: "NEXT_LOCALE=ja", "Accept-Language": "en-US,en;q=0.9" },
  },
  {
    id: "cookie-en",
    headers: { Cookie: "NEXT_LOCALE=en", "Accept-Language": "ja-JP,ja;q=0.9" },
  },
  {
    id: "cookie-ko",
    headers: { Cookie: "NEXT_LOCALE=ko", "Accept-Language": "ja-JP,ja;q=0.9" },
  },
];

async function hop(url: string, headers: Record<string, string>) {
  const response = await fetch(url, { headers, redirect: "manual" });
  return {
    status: response.status,
    location: response.headers.get("location"),
    body: await response.text(),
    url: response.url,
  };
}

function requestUrl(origin: string, pagePath: string): string {
  const url = new URL(pagePath, origin);
  if (url.origin !== new URL(origin).origin) {
    throw new Error(`refused off-origin path ${pagePath}`);
  }
  return url.toString();
}

async function sitemapPaths(origin: string): Promise<string[]> {
  const response = await fetch(requestUrl(origin, "/sitemap.xml"), { redirect: "manual" });
  if (response.status >= 300 && response.status < 400) {
    throw new Error(`sitemap redirected to ${response.headers.get("location")}`);
  }
  if (!response.ok) {
    throw new Error(`sitemap status ${response.status}`);
  }
  const xml = await response.text();
  const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => {
    const url = new URL(match[1] ?? "");
    // The public sitemap is absolute. A loc on another host is not a page we fetch.
    if (url.protocol !== "https:" || url.hostname !== "autoki.app" || !url.pathname.startsWith("/")) {
      throw new Error(`sitemap loc left autoki.app: ${url.href}`);
    }
    return url.pathname;
  });
  if (locs.length === 0) throw new Error("sitemap had no loc");
  const extra = [
    "/ja",
    "/ja/create",
    `/e/${BASELINE_EVENT_ID}`,
    `/en/e/${BASELINE_EVENT_ID}`,
    `/ko/e/${BASELINE_EVENT_ID}`,
  ];
  return [...new Set([...locs, ...extra])];
}

async function mapPool<T, R>(items: T[], size: number, run: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  async function worker() {
    while (next < items.length) {
      const index = next;
      next += 1;
      out[index] = await run(items[index] as T);
    }
  }
  await Promise.all(Array.from({ length: size }, () => worker()));
  return out;
}

async function main(): Promise<void> {
  assertLoopback(beforeOrigin);
  assertLoopback(afterOrigin);
  const paths = await sitemapPaths(afterOrigin);
  const jobs = paths.flatMap((pagePath) =>
    variants.map((variant) => ({ path: `${pagePath}?internal=1`, variant })),
  );

  const rows = await mapPool(jobs, 8, async (job): Promise<RegressionRow> => {
    const [before, after] = await Promise.all([
      observeUrl(hop, requestUrl(beforeOrigin, job.path), job.variant.headers),
      observeUrl(hop, requestUrl(afterOrigin, job.path), job.variant.headers),
    ]);
    return {
      id: `${job.variant.id} ${job.path}`,
      path: job.path,
      variant: job.variant.id,
      headers: job.variant.headers,
      before,
      after,
    };
  });

  const unexpected = rows.filter((row) => regressionReason(row) === "unexpected");
  const intentional = rows.filter((row) => {
    const reason = regressionReason(row);
    return reason !== null && reason !== "unexpected";
  });

  console.log(`rows ${rows.length} intentional ${intentional.length} unexpected ${unexpected.length}`);
  for (const row of unexpected.slice(0, 30)) {
    console.log("---", row.id);
    console.log("before", JSON.stringify(row.before));
    console.log("after ", JSON.stringify(row.after));
  }
  const wrongHead = redirectHeadsDisagree(rows);
  for (const id of wrongHead.slice(0, 30)) console.log("wrong head", id);
  if (unexpected.length > 0 || wrongHead.length > 0) process.exit(1);

  writeFileSync(
    path.join(process.cwd(), "e2e/fixtures/locale-regression.json"),
    `${JSON.stringify(rows, null, 2)}\n`,
  );
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
