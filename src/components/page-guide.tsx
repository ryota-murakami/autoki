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
    <section className="mb-6 rounded-2xl border border-emerald-200 bg-emerald-50/80 px-4 py-3 dark:border-emerald-900 dark:bg-emerald-950/30">
      <h2 className="text-sm font-semibold text-emerald-900 dark:text-emerald-100">
        {title}
      </h2>
      <ol className="mt-2 space-y-1.5">
        {steps.map((step, index) => (
          <li
            key={step}
            className="flex gap-2 text-sm leading-snug text-emerald-950 dark:text-emerald-50"
          >
            <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-[11px] font-bold text-white">
              {index + 1}
            </span>
            <span>{step}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
