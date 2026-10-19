import Link from "next/link";

/** English 404 inside the `lang="en"` document. */
export default function EnglishNotFound() {
  return (
    <div className="mx-auto max-w-xl px-4 py-24 text-center">
      <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Page not found</h1>
      <p className="mt-3 text-slate-600 dark:text-slate-300">
        That link doesn&apos;t match a page. It may have moved, or the address has a typo.
      </p>
      <Link href="/en" className="mt-6 inline-flex text-emerald-700 hover:underline">
        Back to Autoki
      </Link>
    </div>
  );
}
