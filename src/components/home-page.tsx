"use client";

import { ArrowRight, CalendarRange, Globe, Link2, Sparkles } from "lucide-react";
import { useI18n } from "@/lib/i18n/provider";
import { createPath, demoPath } from "@/lib/i18n/paths";
import { CtaLink } from "@/components/cta-link";
import { SiteFooter } from "@/components/site-footer";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";

/**
 * Marketing landing UI. JSON-LD and metadata live on the server page.
 *
 * The hero keeps one create button and one demo button. “See how it works”
 * is a text link in {@link SiteFooter}. Use-case and city-pair lists live
 * in that footer too, so this body stays the product story.
 */
export function HomePage() {
  const { t, locale } = useI18n();

  return (
    <div className="relative overflow-hidden">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[480px] bg-gradient-to-b from-emerald-50 to-transparent dark:from-emerald-950/30" />

      <section className="relative mx-auto max-w-6xl px-4 pb-12 pt-8 sm:px-6 sm:pb-16 sm:pt-16">
        <div className="mx-auto max-w-3xl text-center">
          <div className="mb-5 inline-flex max-w-full items-center gap-2 rounded-full border border-emerald-200 bg-white px-3 py-1.5 text-left text-sm text-emerald-700 shadow-sm sm:mb-6 sm:px-4 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300">
            <Sparkles className="h-4 w-4 shrink-0" aria-hidden />
            {t.landing.badge}
          </div>
          <h1 className="text-[1.7rem] font-bold leading-tight tracking-tight text-slate-900 sm:text-4xl sm:leading-tight lg:text-5xl dark:text-white">
            {t.landing.title}
            <span className="block text-emerald-600">{t.landing.titleHighlight}</span>
          </h1>
          <p className="mt-4 text-base leading-7 text-slate-600 sm:mt-6 sm:text-lg sm:leading-8 dark:text-slate-300">
            {t.landing.description}
          </p>
          <p className="mt-3 text-sm font-medium leading-6 text-emerald-700 dark:text-emerald-300">
            {t.landing.timezoneNote}
          </p>
          <div className="mx-auto mt-8 flex w-full max-w-sm flex-col items-stretch gap-3 sm:max-w-none sm:flex-row sm:items-center sm:justify-center">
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
              className={cn(
                buttonVariants({ variant: "outline", size: "lg" }),
                "w-full sm:w-auto sm:min-w-44",
              )}
            >
              {t.landing.tryAnswer}
            </CtaLink>
          </div>
        </div>
      </section>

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
              <CardContent className="flex h-full flex-col gap-4 pt-6">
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
            <div className="rounded-2xl border border-dashed border-emerald-200 bg-emerald-50/70 p-6 dark:border-emerald-900 dark:bg-emerald-950/20">
              <div className="space-y-3 text-sm">
                <div className="rounded-xl bg-white p-4 shadow-sm dark:bg-slate-950">
                  <p className="font-medium text-slate-900 dark:text-white">🗓 {t.landing.preview.title}</p>
                  <p className="mt-1 text-slate-500">{t.landing.preview.when}</p>
                </div>
                <div className="rounded-xl bg-white p-4 shadow-sm dark:bg-slate-950">
                  <p className="font-medium text-emerald-700">✓ {t.landing.preview.overlap}</p>
                </div>
                <div className="rounded-xl bg-white p-4 shadow-sm dark:bg-slate-950">
                  <p className="text-slate-500">
                    autoki.app{locale === "en" ? "/en" : ""}/e/x7k2m9…
                  </p>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      </section>

      <SiteFooter locale={locale} />
    </div>
  );
}
