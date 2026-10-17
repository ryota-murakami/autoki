/**
 * Short 1–3 step first-time hint used on create, share, answer, and results.
 *
 * Always visible (not a modal) so a refresh still explains the page.
 *
 * @example
 * ```tsx
 * <PageGuide title={t.guide.create.title} steps={t.guide.create.steps} />
 * ```
 */
export function PageGuide({
  title,
  steps,
}: {
  title: string;
  steps: readonly string[];
}) {
  return (
    <section className="mb-4 rounded-2xl border border-emerald-200 bg-emerald-50/80 px-3 py-2.5 sm:mb-6 sm:px-4 sm:py-3 dark:border-emerald-900 dark:bg-emerald-950/30">
      <h2 className="text-xs font-semibold text-emerald-900 sm:text-sm dark:text-emerald-100">
        {title}
      </h2>
      <ol className="mt-1.5 space-y-1 sm:mt-2 sm:space-y-1.5">
        {steps.map((step, index) => (
          <li
            key={step}
            className="flex gap-2 text-xs leading-snug text-emerald-950 sm:text-sm dark:text-emerald-50"
          >
            <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-[10px] font-bold text-white sm:h-5 sm:w-5 sm:text-[11px]">
              {index + 1}
            </span>
            <span>{step}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
