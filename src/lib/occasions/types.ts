import type { SlotDurationMinutes } from "@/lib/slots";

/** Sunday is 0, matching `Date.getDay()`. */
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6;

/**
 * Which calendar days a use-case template should pre-select.
 *
 * Seasonal plans fall back to the next few matching weekdays when the
 * season is too far away or already over, so a page that stays up all year
 * still opens a form people can send this week.
 */
export type DatePlan =
  | { kind: "next-dows"; dows: Weekday[]; count: number }
  | {
      kind: "season-dows";
      startMonth: number;
      startDay: number;
      endMonth: number;
      endDay: number;
      dows: Weekday[];
      limit: number;
      horizonDays: number;
      fallback: { kind: "next-dows"; dows: Weekday[]; count: number };
    }
  | { kind: "friendsgiving" };

/** One language of a use-case: URL slug, form defaults, and the short label. */
export type OccasionLocaleMeta = {
  slug: string;
  label: string;
  formTitle: string;
  blurb: string;
  timeStartMinutes: number;
  timeEndMinutes: number;
  slotDurationMinutes: SlotDurationMinutes;
  dates: DatePlan;
};

/**
 * A scheduling occasion. A side is `null` when that language has no page.
 *
 * Paired sides share an id so hreflang and the create `template` query stay
 * stable when the slugs differ (`bonenkai` / `holiday-party` /
 * `songnyeonhoe`).
 */
export type OccasionMeta = {
  id: string;
  ja: OccasionLocaleMeta | null;
  en: OccasionLocaleMeta | null;
  ko: OccasionLocaleMeta | null;
  related: string[];
};

/** Long-form copy for one landing page. The create form does not load this. */
export type OccasionPageCopy = {
  htmlTitle: string;
  description: string;
  h1: string;
  lead: string;
  pickHeading: string;
  pick: string;
  deadlineHeading: string;
  deadline: string;
  sampleHeading: string;
  sample: string;
  copyLabel: string;
  copiedLabel: string;
  faqHeading: string;
  faqs: Array<{ question: string; answer: string }>;
  cta: string;
  relatedHeading: string;
};
