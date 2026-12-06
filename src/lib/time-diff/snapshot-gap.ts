/**
 * Replace the live hour gap in a title or description.
 *
 * Pair pages quote the current difference, and daylight saving changes it.
 * The locale-regression fixture compares this scrubbed head text, so a
 * later transition does not fail CI. `e2e/locale-regression.ts` calls it
 * while reading HTML. Unit tests call it with the strings {@link pairCopy} returns.
 *
 * @param value - A title or meta description, before or after HTML decoding.
 * @returns The same text with the hour gap replaced by `GAP`.
 * @example
 * ```ts
 * scrubTimeDiffGap("イギリス（ロンドン）とアメリカ（ニューヨーク）の時差は今5時間・時差早見表");
 * ```
 */
export function scrubTimeDiffGap(value: string): string {
  return value
    .replace(/時差は今[^・。]*/g, "時差は今GAP")
    .replace(/time difference: [^|]*\|/g, "time difference: GAP |")
    .replace(/time difference: .*?(?= Daylight saving)/g, "time difference: GAP.");
}
