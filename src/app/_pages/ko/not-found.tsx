import { InternalLink as Link } from "@/components/internal-link";

/** Korean 404 inside the `lang="ko"` document. */
export default function KoreanNotFound() {
  return (
    <div className="mx-auto max-w-xl px-4 py-24 text-center">
      <h1 className="text-2xl font-bold text-slate-900 dark:text-white">페이지를 찾을 수 없습니다</h1>
      <p className="mt-3 text-slate-600 dark:text-slate-300">
        이 주소와 맞는 페이지가 없습니다. 옮겼거나, 주소에 오타가 있을 수 있습니다.
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-x-4 gap-y-2 text-sm">
        <Link href="/ko" className="text-emerald-700 dark:text-emerald-400 dark:hover:text-emerald-300 hover:underline">
          홈으로
        </Link>
        <Link href="/ko/create" className="text-emerald-700 dark:text-emerald-400 dark:hover:text-emerald-300 hover:underline">
          이벤트 만들기
        </Link>
      </div>
    </div>
  );
}
