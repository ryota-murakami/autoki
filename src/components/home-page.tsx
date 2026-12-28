"use client";

import type { ReactNode } from "react";
import { ArrowRight, CalendarRange, Globe, Link2, Sparkles } from "lucide-react";
import { useI18n } from "@/lib/i18n/provider";
import type { HomeSeason } from "@/lib/home-season";
import { createPath, demoPath, occasionPath } from "@/lib/i18n/paths";
import { templateQuickStart, type TemplateChip } from "@/lib/template-chips";
import { CtaLink } from "@/components/cta-link";
import { HomeBlogTeaserView } from "@/components/home-blog-teaser";
import { TemplateQuickStart } from "@/components/template-quick-start";
import { SiteFooter } from "@/components/site-footer";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import type { HomeBlogPattern, HomeBlogTeaser } from "@/lib/blog/home-latest";
import { cn } from "@/lib/utils";

/**
 * Keep 「集めて、」 on one line at phone widths.
 *
 * Japanese has no spaces, so a 360–430px hero used to break 集めて after 集め
 * and leave て、 alone. Phrase-sized inline-blocks wrap only between phrases.
 * {@link HomePage} calls this for the first line of the hero.
 *
 * @param title - Landing title from the message catalog.
 * @returns The title, or phrase spans when it ends with 集めて、.
 */
function HeroTitle({ title }: { title: string }) {
  const tail = "集めて、";
  if (!title.endsWith(tail)) return title;
  const head = title.slice(0, -tail.length);
  // みんなの + 空き時間を is the natural split of the remaining phrase.
  const mid = "空き時間を";
  const lead = head.endsWith(mid) ? head.slice(0, -mid.length) : "";
  if (!lead) {
    return (
      <>
        <span className="inline-block">{head}</span>
        <wbr />
        <span className="inline-block">{tail}</span>
      </>
    );
  }
  return (
    <>
      <span className="inline-block">{lead}</span>
      <wbr />
      <span className="inline-block">{mid}</span>
      <wbr />
      <span className="inline-block">{tail}</span>
    </>
  );
}

/**
 * Marketing landing UI. JSON-LD and metadata live on the server page.
 *
 * The hero keeps the generic create button and the demo button, because
 * most visits are for a blank scheduler. A seasonal card sits above that
 * hero. Through December 20 it opens the year-end guide. From December 21
 * through January it opens the New Year guide. English opens Friendsgiving
 * through Thanksgiving. The date is chosen by the server page and passed
 * in, so this client component does not read the clock. Use-case chips sit
 * under the footnote and open `?template=` forms. The full use-case list
 * stays in {@link SiteFooter}.
 *
 * Rendered by the Japanese, English, and Korean home routes.
 *
 * @param season - Banner for this language. Omitted renders the year-end card, which unit tests still expect.
 * @param englishSeason - Old name for {@link season}. Tests still pass it.
 * @param templateChips - Ordered chips from {@link templateQuickStart}. The server page passes them so the row matches the request clock. Omitted uses the current instant.
 * @param usageNote - Exact event and answer totals. Null leaves the trust line alone.
 * @param latestBlog - Newest diary post for this language. Null on Korean, which has no diary.
 * @param blogPattern - Comparison layout from `?blogPattern=`. Null hides the teaser.
 */
export function HomePage({
  season,
  englishSeason,
  templateChips,
  usageNote,
  preview,
  now,
  latestBlog,
  blogPattern,
}: {
  season?: HomeSeason;
  englishSeason?: HomeSeason;
  templateChips?: TemplateChip[];
  usageNote?: ReactNode;
  /** Dates from {@link landingDemoPreview}. Tests may omit this and keep the catalog copy. */
  preview?: { title: string; when: string; overlap: string };
  /** Clock for chips and the footer. Tests pass a fixed instant. Production omits it. */
  now?: Date;
  latestBlog?: HomeBlogTeaser | null;
  blogPattern?: HomeBlogPattern | null;
}) {
  const { t, locale } = useI18n();
  // Japanese and Korean ignore an English season a test might pass in.
  const card = season ?? (locale === "en" ? englishSeason : undefined) ?? "year-end";
  const copy = card === "new-year" ? t.landing.seasonalNewYear : t.landing.seasonal;
  const figure = preview ?? t.landing.preview;
  const clock = now ?? new Date();
  // The server page passes the row. A direct render, including tests, uses now.
  const chips = templateChips ?? templateQuickStart(locale, clock);
  let seasonal: {
    href: string;
    placement:
      | "seasonal_bonenkai"
      | "seasonal_friendsgiving"
      | "seasonal_holiday_party"
      | "seasonal_shinnenkai"
      | "seasonal_new_year_party";
    kicker: string;
    title: string;
    body: string;
    cta: string;
  };
  if (card === "new-year" && locale === "ja") {
    seasonal = {
      href: occasionPath("shinnenkai", "ja"),
      placement: "seasonal_shinnenkai",
      ...copy,
    };
  } else if (card === "new-year" && locale === "ko") {
    seasonal = {
      href: occasionPath("sinnyeonhoe", "ko"),
      placement: "seasonal_shinnenkai",
      ...copy,
    };
  } else if (card === "new-year") {
    seasonal = {
      href: occasionPath("new-year-party", "en"),
      placement: "seasonal_new_year_party",
      ...copy,
    };
  } else if (locale === "ja") {
    seasonal = {
      href: occasionPath("bonenkai", "ja"),
      placement: "seasonal_bonenkai",
      ...copy,
    };
  } else if (locale === "ko") {
    seasonal = {
      href: occasionPath("songnyeonhoe", "ko"),
      placement: "seasonal_bonenkai",
      ...copy,
    };
  } else if (card === "friendsgiving") {
    // Through Thanksgiving. Copy stays date-neutral so it is still true on the day.
    seasonal = {
      href: occasionPath("friendsgiving", "en"),
      placement: "seasonal_friendsgiving",
      kicker: "Friendsgiving",
      title: "Find a time for Friendsgiving",
      body: "Share a few dates and see when everyone's free. No sign-up.",
      cta: "Plan Friendsgiving",
    };
  } else {
    seasonal = {
      href: occasionPath("holiday-party", "en"),
      placement: "seasonal_holiday_party",
      ...copy,
    };
  }

  return (
    <div className="relative overflow-hidden">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[480px] bg-gradient-to-b from-emerald-50 to-transparent dark:from-emerald-950/30" />

      <section className="relative mx-auto max-w-6xl px-4 pb-10 pt-4 sm:px-6 sm:pb-16 sm:pt-10">
        <div className="mx-auto max-w-3xl text-center">
          <CtaLink
            href={seasonal.href}
            placement={seasonal.placement}
            className="mb-4 flex w-full flex-col gap-3 rounded-2xl border border-emerald-200 bg-white p-3 text-left no-underline shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 sm:mb-10 sm:flex-row sm:items-center sm:gap-6 sm:p-5 dark:border-emerald-900 dark:bg-slate-950/80"
          >
            <span className="min-w-0 flex-1">
              <span className="inline-flex items-center rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">
                {seasonal.kicker}
              </span>
              <span
                data-seasonal-title=""
                className="mt-2 block text-base font-semibold leading-snug text-slate-900 sm:text-lg dark:text-white"
              >
                {seasonal.title}
              </span>
              <span className="mt-1 block text-sm leading-6 text-slate-600 dark:text-slate-300">
                {seasonal.body}
              </span>
            </span>
            <span className={cn(buttonVariants({ size: "lg" }), "pointer-events-none w-full shrink-0 sm:w-auto")}>
              {seasonal.cta}
              <ArrowRight className="h-4 w-4" aria-hidden />
            </span>
          </CtaLink>
          <div className="mb-3 inline-flex max-w-full items-center gap-2 rounded-full border border-emerald-200 bg-white px-3 py-1 text-left text-sm text-emerald-700 shadow-sm sm:mb-6 sm:px-4 sm:py-1.5 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300">
            <Sparkles className="h-4 w-4 shrink-0" aria-hidden />
            {t.landing.badge}
          </div>
          <h1 className="text-[1.7rem] font-bold leading-tight tracking-tight text-slate-900 sm:text-4xl sm:leading-tight lg:text-5xl dark:text-white">
            <HeroTitle title={t.landing.title} />
            <span className="block text-emerald-600">{t.landing.titleHighlight}</span>
          </h1>
          <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-slate-600 sm:mt-5 sm:text-base dark:text-slate-300">
            {t.landing.description}
          </p>
          <div className="mx-auto mt-4 flex w-full max-w-sm flex-col items-center gap-2 sm:mt-6 sm:max-w-none sm:flex-row sm:justify-center">
            <CtaLink
              href={createPath(locale)}
              placement="hero_create"
              className={cn(buttonVariants({ size: "lg" }), "w-full sm:w-auto sm:min-w-44")}
            >
              {t.landing.cta}
              <ArrowRight className="h-4 w-4" aria-hidden />
            </CtaLink>
            <CtaLink
              href={demoPath(locale)}
              placement="hero_demo"
              className="inline-flex min-h-11 items-center justify-center px-2 text-sm font-medium text-slate-600 underline-offset-4 hover:text-emerald-700 dark:hover:text-emerald-300 hover:underline dark:text-slate-300"
            >
              {t.landing.tryAnswer}
            </CtaLink>
          </div>
          <p
            data-hero-note=""
            className="mx-auto mt-2 max-w-md text-xs leading-5 text-slate-500 dark:text-slate-400"
          >
            {t.landing.heroNote}
            {usageNote}
          </p>
          <div className="mt-4 sm:mt-6">
            <TemplateQuickStart
              chips={chips}
              placement="template_chip_home"
              locale={locale}
              title={t.landing.heroChips}
              hint={t.landing.heroChipsHint}
              nowrap
            />
          </div>
          {blogPattern === "a" && latestBlog ? (
            <HomeBlogTeaserView pattern="a" post={latestBlog} locale={locale} />
          ) : null}
        </div>
      </section>

      {blogPattern === "b" && latestBlog ? (
        <HomeBlogTeaserView pattern="b" post={latestBlog} locale={locale} />
      ) : null}

      <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
        <h2 className="mb-8 text-center text-2xl font-semibold text-slate-900 dark:text-white">
          {t.landing.features.title}
        </h2>
        <div className="grid gap-4 md:grid-cols-3">
          {[
            { icon: Link2, ...t.landing.features.share },
            { icon: CalendarRange, ...t.landing.features.overlap },
            { icon: Globe, ...t.landing.features.timezone },
          ].map(({ icon: Icon, title, description }) => (
            <Card key={title} className="h-full">
              <CardContent className="flex h-full flex-col gap-4 pt-4 sm:pt-6">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                  <Icon className="h-5 w-5" aria-hidden />
                </div>
                <div>
                  <h3 className="text-lg font-semibold text-slate-900 dark:text-white">{title}</h3>
                  <p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-400">
                    {description}
                  </p>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>

      <section id="how-it-works" className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
        <Card className="overflow-hidden">
          <CardContent className="grid gap-6 p-5 sm:gap-8 sm:p-8 md:grid-cols-2 md:items-center">
            <div>
              <h2 className="text-2xl font-semibold text-slate-900 dark:text-white">
                {t.landing.steps.title}
              </h2>
              <ol className="mt-6 space-y-4">
                {[t.landing.steps.step1, t.landing.steps.step2, t.landing.steps.step3].map(
                  (step, index) => (
                    <li key={step} className="flex gap-4">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-sm font-semibold text-white">
                        {index + 1}
                      </span>
                      <span className="pt-1 text-slate-700 dark:text-slate-300">{step}</span>
                    </li>
                  ),
                )}
              </ol>
            </div>
            <div
              data-home-preview=""
              className="rounded-2xl border border-dashed border-emerald-200 bg-emerald-50/70 p-6 dark:border-emerald-900 dark:bg-emerald-950/20"
            >
              <div className="space-y-3 text-sm">
                <div className="rounded-xl bg-white p-4 shadow-sm dark:bg-slate-950">
                  <p className="font-medium text-slate-900 dark:text-white">🗓 {figure.title}</p>
                  <p className="mt-1 text-slate-500 dark:text-slate-400">{figure.when}</p>
                </div>
                <div className="rounded-xl bg-white p-4 shadow-sm dark:bg-slate-950">
                  <p className="font-medium text-emerald-700 dark:text-emerald-400 dark:hover:text-emerald-300">✓ {figure.overlap}</p>
                </div>
                <div className="rounded-xl bg-white p-4 shadow-sm dark:bg-slate-950">
                  <p className="text-slate-500 dark:text-slate-400">
                    autoki.app{locale === "en" ? "/en" : locale === "ko" ? "/ko" : ""}/e/x7k2m9…
                  </p>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      </section>

      {blogPattern === "c" && latestBlog ? (
        <HomeBlogTeaserView pattern="c" post={latestBlog} locale={locale} />
      ) : null}

      <SiteFooter locale={locale} now={clock} />
    </div>
  );
}
