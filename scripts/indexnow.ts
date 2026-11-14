/**
 * Tell IndexNow about new or updated public pages on autoki.app.
 *
 * Run after a production deploy, never from a Vercel build:
 *   npm run indexnow
 *   npm run indexnow -- https://autoki.app/blog/YYYY-MM-DD-slug https://autoki.app/en/blog/YYYY-MM-DD-slug
 *
 * No arguments reads https://autoki.app/sitemap.xml. Arguments are the URL
 * list. Either way, /e/*, /en/e/*, /api/*, and any host other than
 * https://autoki.app are left out. The key is public by design.
 */

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  INDEXNOW_ENDPOINT,
  INDEXNOW_KEY,
  INDEXNOW_KEY_FILENAME,
  filterIndexNowUrls,
  indexNowPayloads,
  parseSitemapLocs,
} from "@/lib/indexnow";

const SITEMAP_URL = "https://autoki.app/sitemap.xml";

/**
 * Submit the sitemap, or the URLs passed after `--`, to IndexNow.
 *
 * Invoked by `npm run indexnow`. Exits 1 when the key file drifted, the
 * sitemap cannot be read, nothing public remains, or IndexNow rejects the POST.
 */
async function main(): Promise<void> {
  assertKeyFileMatches();
  const requested = process.argv.slice(2).filter((arg) => arg !== "--");
  const rawUrls = requested.length > 0 ? requested : await readSitemapLocs();
  const payloads = indexNowPayloads(rawUrls);
  const submitted = payloads.reduce((sum, payload) => sum + payload.urlList.length, 0);
  if (submitted === 0) {
    console.error("no public https://autoki.app URLs to submit");
    process.exit(1);
  }
  // Event pages, API routes, and other hosts never leave this machine.
  const rejected = rawUrls.filter((url) => filterIndexNowUrls([url]).length === 0).length;
  if (rejected > 0) {
    console.log(`skipped ${rejected} URL(s) that are not public https://autoki.app pages`);
  }

  for (const payload of payloads) {
    const response = await fetch(INDEXNOW_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify(payload),
    });
    console.log(`IndexNow ${response.status} for ${payload.urlList.length} URLs on ${payload.host}`);
    // 200 and 202 both mean the batch was accepted.
    if (!response.ok) {
      const body = await response.text();
      console.error(body.slice(0, 500));
      process.exit(1);
    }
  }
}

function assertKeyFileMatches(): void {
  const keyFile = resolve(process.cwd(), "public", INDEXNOW_KEY_FILENAME);
  const body = readFileSync(keyFile, "utf8");
  if (body !== INDEXNOW_KEY) {
    console.error(`${keyFile} must contain exactly ${INDEXNOW_KEY}`);
    process.exit(1);
  }
}

async function readSitemapLocs(): Promise<string[]> {
  const response = await fetch(SITEMAP_URL);
  if (!response.ok) {
    console.error(`sitemap fetch failed: ${response.status} ${SITEMAP_URL}`);
    process.exit(1);
  }
  const xml = await response.text();
  const urls = parseSitemapLocs(xml);
  if (urls.length === 0) {
    console.error("sitemap contained no <loc> entries");
    process.exit(1);
  }
  return urls;
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(message);
  process.exit(1);
});
