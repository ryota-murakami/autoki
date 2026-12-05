import { InternalLink as Link } from "@/components/internal-link";

/** Japanese 404 inside the `lang="ja"` document. */
export default function JapaneseNotFound() {
  return (
    <div className="mx-auto max-w-xl px-4 py-24 text-center">
      <h1 className="text-2xl font-bold text-slate-900 dark:text-white">ページが見つかりません</h1>
      <p className="mt-3 text-slate-600 dark:text-slate-300">
        リンクが古いか、入力したアドレスが違うようです。
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-x-4 gap-y-2 text-sm">
        <Link href="/ja" className="text-emerald-700 hover:underline">
          ホームへ戻る
        </Link>
        <Link href="/ja/create" className="text-emerald-700 hover:underline">
          イベントを作成
        </Link>
      </div>
    </div>
  );
}
