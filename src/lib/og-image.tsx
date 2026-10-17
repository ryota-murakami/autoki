import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

export const OG_SIZE = { width: 1200, height: 630 };
export const OG_ALT = "あうとき (Autoki) — timezone meeting scheduler";
export const OG_CONTENT_TYPE = "image/png";

const notoSansJp = readFile(
  join(process.cwd(), "src/assets/fonts/NotoSansJP-OG.otf"),
);

/**
 * Build the site-wide Open Graph / Twitter PNG.
 *
 * Uses a local Noto Sans JP subset so あうとき and the Japanese keyword
 * line render on Slack/LINE/X without a runtime font fetch.
 *
 * @returns An {@link ImageResponse} PNG (1200×630).
 * @example
 * ```ts
 * export default function Image() { return createOgImage(); }
 * ```
 */
export async function createOgImage(): Promise<ImageResponse> {
  const fontData = await notoSansJp;

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          padding: "80px",
          background: "linear-gradient(180deg, #ecfdf5 0%, #f8fafc 55%, #ffffff 100%)",
        }}
      >
        <div
          style={{
            display: "flex",
            fontSize: 28,
            color: "#059669",
            fontWeight: 700,
            letterSpacing: 1,
          }}
        >
          Autoki
        </div>
        <div
          style={{
            display: "flex",
            fontSize: 96,
            fontWeight: 700,
            color: "#0f172a",
            marginTop: 8,
            letterSpacing: -2,
          }}
        >
          あうとき
        </div>
        <div
          style={{
            display: "flex",
            fontSize: 36,
            color: "#334155",
            marginTop: 24,
          }}
        >
          Timezone meeting scheduler
        </div>
        <div
          style={{
            display: "flex",
            fontSize: 24,
            color: "#64748b",
            marginTop: 20,
          }}
        >
          日程調整 · 時差 · 海外ミーティング
        </div>
      </div>
    ),
    {
      ...OG_SIZE,
      fonts: [
        {
          name: "Noto Sans JP",
          data: fontData,
          weight: 700,
          style: "normal",
        },
      ],
    },
  );
}
