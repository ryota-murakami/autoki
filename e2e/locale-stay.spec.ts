import { BASELINE_EVENT_ID, BASELINE_ORGANIZER_KEY } from "./fixtures/baseline";
import { expect, test } from "./fixtures/coverage";
import { expectLocaleSteady, installStayClock, workerOrigin } from "./locale-stay";

/**
 * One URL per screen template, not every city or diary slug.
 *
 * The visual suite uses the same cut (`e2e/screens.ts`). Event pages are
 * included because `/e/...` is the shared link the migration must not rewrite.
 * These tests only GET. They never POST, so they do not race a writer on
 * the worker's libsql file. `fullyParallel` plus `scripts/e2e-parallel.sh`
 * already give each worker its own server and its own database file.
 */
test.describe.configure({ mode: "parallel" });

type StayLang = "ja" | "en" | "ko";

type StayPage = {
  pathname: string;
  /** Extra query without `internal`. Organizer pages pass `key=`. */
  search?: string;
};

type Visitor = {
  id: string;
  label: string;
  locale: string;
  acceptLanguage: string;
  cookie: StayLang | null;
};

const visitors: readonly Visitor[] = [
  {
    id: "ja",
    label: "ja browser",
    locale: "ja-JP",
    acceptLanguage: "ja-JP,ja;q=0.9",
    cookie: null,
  },
  {
    id: "en",
    label: "en browser",
    locale: "en-US",
    acceptLanguage: "en-US,en;q=0.9",
    cookie: null,
  },
  {
    id: "ko",
    label: "ko browser",
    locale: "ko-KR",
    acceptLanguage: "ko-KR,ko;q=0.9",
    cookie: null,
  },
  {
    id: "fr",
    label: "fr browser",
    locale: "fr-FR",
    acceptLanguage: "fr-FR,fr;q=0.9",
    cookie: null,
  },
  {
    id: "zh",
    label: "zh browser",
    locale: "zh-CN",
    acceptLanguage: "zh-CN,zh;q=0.9",
    cookie: null,
  },
  {
    id: "ja-saved-ko",
    label: "ja browser with saved ko",
    locale: "ja-JP",
    acceptLanguage: "ja-JP,ja;q=0.9",
    cookie: "ko",
  },
  {
    id: "en-saved-ja",
    label: "en browser with saved ja",
    locale: "en-US",
    acceptLanguage: "en-US,en;q=0.9",
    cookie: "ja",
  },
  {
    id: "ko-saved-en",
    label: "ko browser with saved en",
    locale: "ko-KR",
    acceptLanguage: "ko-KR,ko;q=0.9",
    cookie: "en",
  },
];

const key = `key=${BASELINE_ORGANIZER_KEY}`;

function eventPages(prefix: "" | "/en" | "/ko"): StayPage[] {
  const id = BASELINE_EVENT_ID;
  return [
    { pathname: `${prefix}/e/${id}` },
    { pathname: `${prefix}/e/${id}/results`, search: key },
    { pathname: `${prefix}/e/${id}/edit`, search: key },
    { pathname: `${prefix}/e/${id}/created`, search: key },
  ];
}

const pages: readonly StayPage[] = [
  { pathname: "/" },
  { pathname: "/create" },
  { pathname: "/demo" },
  { pathname: "/jisa" },
  { pathname: "/jisa/tokyo-seoul" },
  { pathname: "/jisa/keisan" },
  { pathname: "/tsukaikata" },
  { pathname: "/tsukaikata/meeting" },
  { pathname: "/hikaku" },
  { pathname: "/hikaku/chouseisan" },
  { pathname: "/blog" },
  { pathname: "/blog/2026-10-22-hello" },
  ...eventPages(""),
  { pathname: "/en" },
  { pathname: "/en/create" },
  { pathname: "/en/demo" },
  { pathname: "/en/time-difference" },
  { pathname: "/en/time-difference/tokyo-seoul" },
  { pathname: "/en/meeting-planner" },
  { pathname: "/en/use-cases" },
  { pathname: "/en/use-cases/holiday-party" },
  { pathname: "/en/alternatives" },
  { pathname: "/en/alternatives/doodle" },
  { pathname: "/en/blog" },
  { pathname: "/en/blog/2026-10-22-hello" },
  ...eventPages("/en"),
  { pathname: "/ko" },
  { pathname: "/ko/create" },
  { pathname: "/ko/demo" },
  { pathname: "/ko/use-cases" },
  { pathname: "/ko/use-cases/songnyeonhoe" },
  ...eventPages("/ko"),
];

/**
 * Where an arrival should still be after the proxy runs.
 *
 * Exact `/` follows the saved cookie, then the top Accept-Language.
 * Every other path is the URL the visitor typed. `fr` and `zh` stay on
 * Japanese for `/` because those tags are not ja, en, or ko.
 */
function settled(pathname: string, visitor: Visitor): { pathname: string; lang: StayLang } {
  const direct = { pathname, lang: langOf(pathname) };
  if (pathname !== "/") return direct;
  if (visitor.cookie === "en") return { pathname: "/en", lang: "en" };
  if (visitor.cookie === "ko") return { pathname: "/ko", lang: "ko" };
  if (visitor.cookie === "ja") return { pathname: "/", lang: "ja" };
  if (visitor.id === "en") return { pathname: "/en", lang: "en" };
  if (visitor.id === "ko") return { pathname: "/ko", lang: "ko" };
  return { pathname: "/", lang: "ja" };
}

function langOf(pathname: string): StayLang {
  if (pathname === "/en" || pathname.startsWith("/en/")) return "en";
  if (pathname === "/ko" || pathname.startsWith("/ko/")) return "ko";
  return "ja";
}

function openPath(page: StayPage): string {
  const params = new URLSearchParams(page.search ?? "");
  params.set("internal", "1");
  return `${page.pathname}?${params.toString()}`;
}

for (const visitor of visitors) {
  test.describe(visitor.label, () => {
    test.use({
      locale: visitor.locale,
      extraHTTPHeaders: { "Accept-Language": visitor.acceptLanguage },
    });

    for (const target of pages) {
      const stay = settled(target.pathname, visitor);

      test(`opening ${target.pathname} does not leave ${stay.pathname}`, async ({ page, baseURL }) => {
        // Arrange — clock before goto, cookie on this worker's origin
        await installStayClock(page);
        if (visitor.cookie) {
          await page.context().addCookies([
            { name: "NEXT_LOCALE", value: visitor.cookie, url: workerOrigin(baseURL) },
          ]);
        }

        // Act
        const response = await page.goto(openPath(target));

        // Assert — final document is the page language, then 3s of page time changes nothing
        expect(response?.status() ?? 0).toBeLessThan(400);
        await expectLocaleSteady(page, stay.pathname, stay.lang);
      });
    }
  });
}
