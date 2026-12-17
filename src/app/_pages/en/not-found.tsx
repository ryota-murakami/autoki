import { InternalLink as Link } from "@/components/internal-link";

/** English 404 inside the `lang="en"` document. */
export default function EnglishNotFound() {
  return (
    <div className="mx-auto max-w-xl px-4 py-24 text-center">
      <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Page not found</h1>
      <p className="mt-3 text-slate-600 dark:text-slate-300">
        That link doesn&apos;t match a page. It may have moved, or the address has a typo.
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-x-4 gap-y-2 text-sm">
        <Link href="/en" className="text-emerald-700 dark:text-emerald-400 dark:hover:text-emerald-300 hover:underline">
          Back to home
        </Link>
        <Link href="/en/create" className="text-emerald-700 dark:text-emerald-400 dark:hover:text-emerald-300 hover:underline">
          Create an event
        </Link>
      </div>
    </div>
  );
}
