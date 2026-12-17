import { InternalLink as Link } from "@/components/internal-link";
import { LocaleJumpLink } from "@/components/locale-jump-link";
import { SiteFrame } from "@/components/site-frame";
import "./globals.css";

/**
 * 404 for paths that match neither locale tree.
 *
 * There is no top-level layout, so this file owns `<html>`. Japanese is the
 * default language; English is one link away.
 */
export default function RootNotFound() {
  return (
    <SiteFrame locale="ja">
      <div className="mx-auto max-w-xl px-4 py-24 text-center">
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">ページが見つかりません</h1>
        <p className="mt-3 text-slate-600 dark:text-slate-300">Page not found.</p>
        <div className="mt-6 flex flex-wrap justify-center gap-x-4 gap-y-2 text-sm">
          <Link href="/" className="text-emerald-700 dark:text-emerald-400 dark:hover:text-emerald-300 hover:underline">
            ホーム
          </Link>
          <Link href="/create" className="text-emerald-700 dark:text-emerald-400 dark:hover:text-emerald-300 hover:underline">
            イベントを作成
          </Link>
          <LocaleJumpLink locale="en" href="/en" className="text-emerald-700 dark:text-emerald-400 dark:hover:text-emerald-300 hover:underline">
            English
          </LocaleJumpLink>
          <LocaleJumpLink locale="en" href="/en/create" className="text-emerald-700 dark:text-emerald-400 dark:hover:text-emerald-300 hover:underline">
            Create an event
          </LocaleJumpLink>
          <LocaleJumpLink locale="ko" href="/ko" className="text-emerald-700 dark:text-emerald-400 dark:hover:text-emerald-300 hover:underline">
            한국어
          </LocaleJumpLink>
          <LocaleJumpLink locale="ko" href="/ko/create" className="text-emerald-700 dark:text-emerald-400 dark:hover:text-emerald-300 hover:underline">
            이벤트 만들기
          </LocaleJumpLink>
        </div>
      </div>
    </SiteFrame>
  );
}
