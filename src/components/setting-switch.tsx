/**
 * One settings row: a label, a single-line hint, and a switch.
 *
 * The create form uses this for 「たぶん」. The label's `htmlFor` points at
 * the switch so a click on the words toggles it. The control is a button
 * with `role="switch"` so Space and Enter work without a custom key handler.
 *
 * @param id - Associates the label and the `aria-describedby` hint.
 * @param checked - True when the setting is on.
 * @param onCheckedChange - Called with the next boolean.
 * @example
 * ```tsx
 * <SettingSwitch id="allow-maybe" label="Allow Maybe" hint="Yes or no only when off." checked onCheckedChange={setOn} />
 * ```
 */
export function SettingSwitch({
  id,
  label,
  hint,
  checked,
  onCheckedChange,
}: {
  id: string;
  label: string;
  hint: string;
  checked: boolean;
  onCheckedChange: (next: boolean) => void;
}) {
  const labelId = `${id}-label`;
  const hintId = `${id}-hint`;

  return (
    <div className="flex items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-700 dark:bg-slate-950">
      <div className="min-w-0">
        <label
          id={labelId}
          htmlFor={id}
          className="block text-sm font-semibold leading-5 text-slate-900 dark:text-slate-100"
        >
          {label}
        </label>
        <p id={hintId} className="mt-1 text-sm leading-5 text-slate-500 dark:text-slate-400">
          {hint}
        </p>
      </div>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        aria-labelledby={labelId}
        aria-describedby={hintId}
        data-switch={checked ? "on" : "off"}
        onClick={() => onCheckedChange(!checked)}
        className={`relative inline-flex h-11 w-16 shrink-0 items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 ${
          checked ? "bg-emerald-600" : "bg-slate-300 dark:bg-slate-600"
        }`}
      >
        <span
          aria-hidden
          className={`inline-block h-7 w-7 rounded-full bg-white shadow transition-transform ${
            checked ? "translate-x-8" : "translate-x-1"
          }`}
        />
      </button>
    </div>
  );
}
