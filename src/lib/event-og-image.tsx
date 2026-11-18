import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import {
  EVENT_OG_BRAND,
  EVENT_OG_CTA,
  eventOgTitleLayout,
  type EventOgSource,
} from "@/lib/event-og";
import type { Locale } from "@/lib/i18n/messages";
import { OG_IMAGE_HEIGHT, OG_IMAGE_WIDTH } from "@/lib/site";

const FONT_PATH = join(process.cwd(), "src/assets/fonts/NotoSansJP-Bold.ttf");
const KO_FONT_PATH = join(process.cwd(), "src/assets/fonts/NotoSansKR-700.woff");
const ICON_PATH = join(process.cwd(), "public/icon-512.png");

let fontPromise: Promise<Buffer> | null = null;
let koFontPromise: Promise<Buffer> | null = null;
let iconPromise: Promise<string> | null = null;

/**
 * Bundled Noto Sans JP Bold.
 *
 * Read from disk so a build or a request never downloads a font. The file is
 * a hint-free subset of Noto Sans JP (OFL) covering Latin and Japanese in
 * the BMP, which is what event titles use.
 *
 * @returns The TTF bytes passed to {@link ImageResponse}.
 */
function loadOgFont(): Promise<Buffer> {
  fontPromise ??= readFile(FONT_PATH);
  return fontPromise;
}

/**
 * Hangul for the Korean card. Japanese titles still use {@link loadOgFont}.
 *
 * @returns Noto Sans KR Bold, covering Hangul syllables.
 */
function loadKoreanOgFont(): Promise<Buffer> {
  koFontPromise ??= readFile(KO_FONT_PATH);
  return koFontPromise;
}

/**
 * Brand mark already shipped as the app icon.
 *
 * @returns A PNG data URL Satori can paint.
 */
function loadOgIcon(): Promise<string> {
  iconPromise ??= readFile(ICON_PATH).then(
    (buf) => `data:image/png;base64,${buf.toString("base64")}`,
  );
  return iconPromise;
}

/**
 * Common card bytes when the event cannot be drawn.
 *
 * The HTML points missing events at this file directly. The image route
 * also returns it so a stale unfurl URL still shows the brand card.
 *
 * @param locale - Japanese or English common art.
 * @returns PNG response. This path does not record analytics.
 */
export async function staticEventOgResponse(locale: Locale): Promise<Response> {
  const file =
    locale === "en"
      ? "autoki-og-en-1200x630.png"
      : locale === "ko"
        ? "autoki-og-ko-1200x630.png"
        : "autoki-og-1200x630.png";
  const data = await readFile(join(process.cwd(), "public", file));
  return new Response(data, {
    headers: { "Content-Type": "image/png" },
  });
}

/**
 * Paint one share card.
 *
 * Only the title, the candidate span, the call to action, and the brand are
 * drawn. Caller must not pass names or answer counts; this function has no
 * parameter for them.
 *
 * @param locale - Card language.
 * @param event - Title plus optional slot columns for the span.
 * @param period - Already formatted span, or null to omit the line.
 * @returns PNG bytes at 1200×630.
 * @throws When Satori or the bundled font cannot produce a PNG.
 * @example
 * ```ts
 * await renderEventOpenGraphImage("ja", { title: "忘年会" }, "11/20(金)〜11/27(金)");
 * ```
 */
export async function renderEventOpenGraphImage(
  locale: Locale,
  event: EventOgSource,
  period: string | null,
): Promise<Uint8Array> {
  const [font, koFont, icon] = await Promise.all([
    loadOgFont(),
    locale === "ko" ? loadKoreanOgFont() : Promise.resolve(null),
    loadOgIcon(),
  ]);
  const title = eventOgTitleLayout(event.title, locale);
  const brand = EVENT_OG_BRAND[locale];
  const cta = EVENT_OG_CTA[locale];

  const response = new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        backgroundColor: "#ecfdf5",
        backgroundImage: "linear-gradient(145deg, #f0fdf4 0%, #d1fae5 62%, #a7f3d0 100%)",
        fontFamily: "Noto Sans JP",
      }}
    >
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          flexGrow: 1,
          padding: "48px 72px 24px",
          justifyContent: "center",
        }}
      >
        <div style={{ display: "flex", alignItems: "center" }}>
          {/* Satori paints a plain img. next/image does not run in ImageResponse. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={icon} alt="" width={88} height={88} />
          <div style={{ display: "flex", flexDirection: "column", marginLeft: 20 }}>
            <div
              style={{
                display: "flex",
                fontSize: 36,
                fontWeight: 700,
                color: "#064e3b",
                lineHeight: 1.1,
              }}
            >
              {brand}
            </div>
            <div
              style={{
                display: "flex",
                fontSize: 22,
                fontWeight: 700,
                color: "#059669",
                marginTop: 4,
              }}
            >
              autoki.app
            </div>
          </div>
        </div>
        <div
          style={{
            display: "flex",
            marginTop: 32,
            width: 1040,
            fontSize: title.fontSize,
            fontWeight: 700,
            lineHeight: 1.25,
            color: "#0f172a",
          }}
        >
          {title.text}
        </div>
        {period ? (
          <div
            style={{
              display: "flex",
              marginTop: 18,
              fontSize: 36,
              fontWeight: 700,
              color: "#047857",
            }}
          >
            {period}
          </div>
        ) : null}
      </div>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          height: 112,
          backgroundColor: "#059669",
          color: "#ffffff",
          fontSize: 34,
          fontWeight: 700,
        }}
      >
        {cta}
      </div>
    </div>,
    {
      width: OG_IMAGE_WIDTH,
      height: OG_IMAGE_HEIGHT,
      fonts: [
        {
          name: "Noto Sans JP",
          data: font,
          weight: 700,
          style: "normal",
        },
        // Same family so a Hangul title uses KR and a Japanese title uses JP.
        ...(koFont
          ? [
              {
                name: "Noto Sans JP",
                data: koFont,
                weight: 700 as const,
                style: "normal" as const,
              },
            ]
          : []),
      ],
    },
  );

  return new Uint8Array(await response.arrayBuffer());
}
