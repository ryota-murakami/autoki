import { formatInTimeZone, fromZonedTime } from "date-fns-tz";

/** A decided block is one date plus a start and end, not a sliced grid. */
export const MAX_FIXED_BLOCKS = 3;

export type FixedBlock = {
  date: string;
  startMinutes: number;
  endMinutes: number;
  /** Start key stored in answers, `yyyy-MM-ddTHH:mm`. */
  slotKey: string;
};

const DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const ENCODED = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})\/(\d{2}):(\d{2})$/;

export type FixedBlockError = "dates_required" | "time_invalid";

/**
 * One already-decided date and clock range for an attendance poll.
 *
 * The create form and `POST /api/events` call {@link readFixedBlocks}.
 * The value is stored in `specific_datetimes` so existing range events
 * keep their own columns. Answers still use the start {@link FixedBlock.slotKey}.
 */

function pad2(value: number): string {
  return value.toString().padStart(2, "0");
}

function isRealDate(value: string): boolean {
  const match = DATE.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

function isHalfHour(minutes: number): boolean {
  return Number.isInteger(minutes) && minutes >= 0 && minutes <= 24 * 60 && minutes % 30 === 0;
}

function clock(minutes: number): string {
  if (minutes >= 24 * 60) return "24:00";
  return `${pad2(Math.floor(minutes / 60))}:${pad2(minutes % 60)}`;
}

/**
 * Encode one block the way `specific_datetimes` stores it.
 *
 * The slash keeps {@link parseSpecificDatetimes} from treating it as a
 * grid datetime. Invalid clocks return null.
 *
 * @param date - `yyyy-MM-dd`.
 * @param startMinutes - Start, minutes from midnight, on a half hour.
 * @param endMinutes - End, exclusive, after the start.
 * @returns `yyyy-MM-ddTHH:mm/HH:mm`, or null when the block cannot be stored.
 */
export function encodeFixedBlock(
  date: string,
  startMinutes: number,
  endMinutes: number,
): string | null {
  if (!isRealDate(date) || !isHalfHour(startMinutes) || !isHalfHour(endMinutes)) return null;
  if (endMinutes <= startMinutes) return null;
  return `${date}T${clock(startMinutes)}/${clock(endMinutes)}`;
}

function blockFromEncoded(value: string): FixedBlock | null {
  const match = ENCODED.exec(value);
  if (!match) return null;
  const date = match[1];
  const startMinutes = Number(match[2]) * 60 + Number(match[3]);
  const endHour = Number(match[4]);
  const endMinute = Number(match[5]);
  const endMinutes = endHour * 60 + endMinute;
  const encoded = encodeFixedBlock(date, startMinutes, endMinutes);
  if (!encoded) return null;
  return {
    date,
    startMinutes,
    endMinutes,
    slotKey: `${date}T${clock(startMinutes)}`,
  };
}

function blockFromObject(value: unknown): FixedBlock | "time_invalid" | null {
  if (!value || typeof value !== "object") return null;
  const record = value as { date?: unknown; startMinutes?: unknown; endMinutes?: unknown };
  if (typeof record.date !== "string") return null;
  if (typeof record.startMinutes !== "number" || typeof record.endMinutes !== "number") {
    return null;
  }
  if (!isRealDate(record.date) || !isHalfHour(record.startMinutes) || !isHalfHour(record.endMinutes)) {
    return "time_invalid";
  }
  if (record.endMinutes <= record.startMinutes) return "time_invalid";
  const encoded = encodeFixedBlock(record.date, record.startMinutes, record.endMinutes);
  // The checks above are the same ones encodeFixedBlock applies.
  /* v8 ignore next */
  if (!encoded) return "time_invalid";
  return blockFromEncoded(encoded);
}

/**
 * Read stored `specific_datetimes` text into decided blocks.
 *
 * Range and datetime events store other JSON here. Those values parse as
 * an empty list so an old row never grows attendance buttons.
 *
 * @param raw - Column text, an encoded list, or null.
 * @returns Blocks in stored order. Duplicates of the same start are dropped.
 */
export function parseFixedBlocks(raw: string | string[] | null | undefined): FixedBlock[] {
  let list: unknown = raw;
  if (typeof raw === "string") {
    try {
      list = JSON.parse(raw) as unknown;
    } catch {
      return [];
    }
  }
  if (!Array.isArray(list)) return [];

  const blocks: FixedBlock[] = [];
  const seen = new Set<string>();
  for (const item of list) {
    if (typeof item !== "string") continue;
    const block = blockFromEncoded(item);
    if (!block || seen.has(block.slotKey)) continue;
    seen.add(block.slotKey);
    blocks.push(block);
  }
  return blocks;
}

/**
 * Validate the create payload for 「日時を決めて出欠を聞く」.
 *
 * The create form sends `{ date, startMinutes, endMinutes }`. An empty list
 * or more than {@link MAX_FIXED_BLOCKS} is `dates_required`. A clock that
 * does not move forward is `time_invalid`.
 *
 * @param input - `fixedBlocks` from the create request.
 * @returns The blocks to store, or a stable error code.
 */
export function readFixedBlocks(
  input: unknown,
): { ok: true; blocks: FixedBlock[] } | { ok: false; error: FixedBlockError } {
  if (!Array.isArray(input) || input.length === 0 || input.length > MAX_FIXED_BLOCKS) {
    return { ok: false, error: "dates_required" };
  }

  const blocks: FixedBlock[] = [];
  const seen = new Set<string>();
  for (const item of input) {
    const block = typeof item === "string" ? blockFromEncoded(item) : blockFromObject(item);
    if (block === "time_invalid") return { ok: false, error: "time_invalid" };
    if (!block) return { ok: false, error: "dates_required" };
    if (seen.has(block.slotKey)) return { ok: false, error: "dates_required" };
    seen.add(block.slotKey);
    blocks.push(block);
  }
  return { ok: true, blocks };
}

/**
 * JSON text for the `specific_datetimes` column.
 *
 * {@link readFixedBlocks} is the only writer. The slash form is what
 * {@link parseFixedBlocks} reads back.
 *
 * @param blocks - Validated blocks.
 * @returns A JSON array of encoded blocks.
 */
export function serializeFixedBlocks(blocks: FixedBlock[]): string {
  return JSON.stringify(
    blocks.map((block) => `${block.date}T${clock(block.startMinutes)}/${clock(block.endMinutes)}`),
  );
}

/**
 * Length of one decided block, in minutes.
 *
 * Passed-time checks use this instead of the event's single slot length,
 * because a second date can be a different length.
 *
 * @param block - One attendance option.
 * @returns End minus start. Always positive for a block {@link encodeFixedBlock} accepted.
 */
export function fixedBlockDuration(block: FixedBlock): number {
  return block.endMinutes - block.startMinutes;
}

export type FixedClockLabel = {
  /** Organizer `HH:mm–HH:mm`. */
  organizerRange: string;
  /** Viewer `HH:mm–HH:mm` when the zones differ, otherwise null. */
  viewerRange: string | null;
};

/**
 * Clock range in the organizer zone, plus the viewer's clocks when they differ.
 *
 * The answer page calls this under the date. A bad zone falls back to the
 * organizer clocks only.
 *
 * @param block - Decided block.
 * @param organizerTimezone - Zone the clocks were written in.
 * @param viewerTimezone - Zone selected on the answer page.
 * @returns Organizer range and, when useful, the viewer's range.
 */
export function fixedClockLabel(
  block: FixedBlock,
  organizerTimezone: string,
  viewerTimezone: string,
): FixedClockLabel {
  const organizerRange = `${clock(block.startMinutes)}–${clock(block.endMinutes)}`;
  if (viewerTimezone === organizerTimezone) {
    return { organizerRange, viewerRange: null };
  }
  try {
    const start = fromZonedTime(
      `${block.date}T${clock(block.startMinutes)}:00`,
      organizerTimezone,
    );
    const end = new Date(start.getTime() + fixedBlockDuration(block) * 60_000);
    const viewerRange = `${formatInTimeZone(start, viewerTimezone, "HH:mm")}–${formatInTimeZone(end, viewerTimezone, "HH:mm")}`;
    return { organizerRange, viewerRange };
  } catch {
    return { organizerRange, viewerRange: null };
  }
}
