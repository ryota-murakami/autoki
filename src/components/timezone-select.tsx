"use client";

import { useI18n } from "@/lib/i18n/provider";
import { timezoneSelectOptions } from "@/lib/slots";

/**
 * Shared IANA timezone `<select>` for create, answer, and results.
 *
 * @param extra - Browser or organizer zone to keep selectable when unlisted.
 */
export function TimezoneSelect({
  id,
  value,
  onChange,
  extra,
}: {
  id: string;
  value: string;
  onChange: (timezone: string) => void;
  extra?: string | null | Array<string | null | undefined>;
}) {
  const { locale } = useI18n();
  const extras = Array.isArray(extra) ? extra : [extra];
  // The selected zone must be an <option>, or the browser shows the first preset.
  return (
    <select
      id={id}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      className="flex h-11 w-full rounded-xl border border-slate-200 bg-white px-4 text-base sm:text-sm dark:border-slate-700 dark:bg-slate-950"
    >
      {timezoneSelectOptions([value, ...extras], locale).map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  );
}
