import Link from "next/link";

/** Japanese 404 inside the `lang="ja"` document. */
export default function JapaneseNotFound() {
  return (
    <div className="mx-auto max-w-xl px-4 py-24 text-center">
      <h1 className="text-2xl font-bold text-slate-900 dark:text-white">ページが見つかりません</h1>
      <p className="mt-3 text-slate-600 dark:text-slate-300">
        リンクが古いか、入力したアドレスが違うようです。
      </p>
      <Link href="/" className="mt-6 inline-flex text-emerald-700 hover:underline">
        ホームへ戻る
      </Link>
    </div>
  );
}
