import type { AlternativeId } from "@/lib/alternatives/meta";

/** One cell in a comparison table. Links are citations, not decorations. */
export type ComparisonFact = {
  text: string;
  links?: Array<{ href: string; label: string }>;
};

export type ComparisonRow = {
  feature: string;
  autoki: ComparisonFact;
  other: ComparisonFact;
};

export type ComparisonFaq = {
  question: string;
  answer: string;
};

export type SourceLink = {
  label: string;
  href: string;
};

/**
 * Copy for one competitor article.
 *
 * Rendered by {@link AlternativePageView}. Strings are the whole fact:
 * callers do not append claims that are not in this object.
 */
export type AlternativePageCopy = {
  htmlTitle: string;
  description: string;
  h1: string;
  lead: string;
  asOf: string;
  tableHeading: string;
  featureColumn: string;
  autokiColumn: string;
  rows: ComparisonRow[];
  pickOtherHeading: string;
  pickOther: string[];
  pickAutokiHeading: string;
  pickAutoki: string[];
  faqHeading: string;
  faqs: ComparisonFaq[];
  cta: string;
  demo: string;
  sourcesHeading: string;
  sources: SourceLink[];
  othersHeading: string;
  guidesHeading: string;
};

/** One row of the index summary table. `id` is `autoki` or a catalog id. */
export type AlternativeIndexRow = {
  id: AlternativeId | "autoki";
  name: string;
  create: string;
  price: string;
  answer: string;
};

/**
 * Copy for `/hikaku`, `/en/alternatives`, or `/ko/alternatives`.
 *
 * The table is a summary. Detail and citations live on each article.
 */
export type AlternativeIndexCopy = {
  htmlTitle: string;
  description: string;
  h1: string;
  lead: string;
  asOf: string;
  tableHeading: string;
  columns: { tool: string; create: string; price: string; answer: string };
  rows: AlternativeIndexRow[];
  faqHeading: string;
  faqs: ComparisonFaq[];
  cta: string;
  demo: string;
  guidesHeading: string;
};
