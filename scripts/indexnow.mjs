/**
 * Submit the live sitemap to IndexNow (Bing and Yandex).
 *
 * Run after a production deploy:
 *   npm run indexnow
 *
 * The key file is already public at /{key}.txt. This script does not print
 * secrets; the key is the IndexNow verification token and is meant to be public.
 */

import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const KEY_FILE = "712c5dbe3b3410c0d7ebe29c138db828.txt";
const site = (process.env.NEXT_PUBLIC_SITE_URL || "https://autoki.app").replace(/\/+$/, "");
const key = readFileSync(resolve(process.cwd(), "public", KEY_FILE), "utf8").trim();

const sitemapResponse = await fetch(`${site}/sitemap.xml`);
if (!sitemapResponse.ok) {
  console.error(`sitemap fetch failed: ${sitemapResponse.status}`);
  process.exit(1);
}
const xml = await sitemapResponse.text();
const urlList = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]);
if (urlList.length === 0) {
  console.error("sitemap contained no <loc> entries");
  process.exit(1);
}

const response = await fetch("https://api.indexnow.org/indexnow", {
  method: "POST",
  headers: { "Content-Type": "application/json; charset=utf-8" },
  body: JSON.stringify({
    host: new URL(site).host,
    key,
    keyLocation: `${site}/${key}.txt`,
    urlList,
  }),
});

console.log(
  `IndexNow ${response.status} for ${urlList.length} URLs on ${new URL(site).host}`,
);
if (!response.ok && response.status !== 202) {
  const body = await response.text();
  console.error(body.slice(0, 500));
  process.exit(1);
}
