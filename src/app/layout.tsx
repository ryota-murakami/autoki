import type { Metadata } from "next";
import { Noto_Sans_JP } from "next/font/google";
import { I18nProvider } from "@/lib/i18n/provider";
import { SiteHeader } from "@/components/site-header";
import "./globals.css";

const notoSansJp = Noto_Sans_JP({
  subsets: ["latin"],
  variable: "--font-noto-sans-jp",
  weight: ["400", "500", "700"],
});

export const metadata: Metadata = {
  title: "あうとき (Autoki) — タイムゾーン調整スケジューラ",
  description:
    "候補日時を共有して、参加者の空き時間を集約。タイムゾーンを跨いだミーティング調整を簡単に。",
  openGraph: {
    title: "あうとき (Autoki)",
    description: "軽量・共有可能なタイムゾーンミーティング調整ツール",
    locale: "ja_JP",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ja">
      <body className={`${notoSansJp.variable} antialiased`}>
        <I18nProvider>
          <SiteHeader />
          <main>{children}</main>
        </I18nProvider>
      </body>
    </html>
  );
}
