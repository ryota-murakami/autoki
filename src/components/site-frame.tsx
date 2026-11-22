import { Suspense, type ReactNode } from "react";
import { LocaleSuggestion } from "@/components/locale-suggestion";
import { PageViewTracker } from "@/components/page-view-tracker";
import { ProductHuntWelcome } from "@/components/product-hunt-welcome";
import { SiteHeader } from "@/components/site-header";
import { inter, notoSansJp, notoSansKr } from "@/app/fonts";
import { listPosts } from "@/lib/blog/posts";
import type { Locale } from "@/lib/i18n/messages";
import type { BlogSwitchPost } from "@/lib/i18n/paths";
import { InternalQueryProvider } from "@/components/internal-link";
import { I18nProvider } from "@/lib/i18n/provider";

/**
 * Shared document shell for the Japanese and English root layouts.
 *
 * Each route group owns its own `<html>` so `lang` is in the first byte of
 * the response. Passing `locale` from that layout keeps the client tree on
 * the same language as the URL.
 *
 * @param locale - `ja` for unprefixed routes, `en` for `/en`.
 * @param children - The matched page.
 * @example
 * ```tsx
 * <SiteFrame locale="en">{children}</SiteFrame>
 * ```
 */
export function SiteFrame({
  locale,
  children,
}: {
  locale: Locale;
  children: ReactNode;
}) {
  // Passed into the client banner so a Japanese-only diary post links to `/en`.
  const englishBlogSlugs = listPosts("en").map((post) => post.slug);
  // Slug and date only. The header uses this to avoid a 404 on a different topic.
  const blogPosts: BlogSwitchPost[] = (["ja", "en"] as const).flatMap((code) =>
    listPosts(code).map((post) => ({
      slug: post.slug,
      date: post.date,
      locale: post.lang,
    })),
  );

  return (
    <html
      lang={locale}
      className={`${notoSansJp.variable} ${inter.variable}${locale === "ko" ? ` ${notoSansKr.variable}` : ""}`}
    >
      <body className="font-sans antialiased">
        <I18nProvider locale={locale}>
          <InternalQueryProvider>
            <PageViewTracker />
            <SiteHeader blogPosts={blogPosts} />
            {/* Search params suspend; the banner is optional and must not block the page. */}
            <Suspense fallback={null}>
              <ProductHuntWelcome />
              <LocaleSuggestion englishBlogSlugs={englishBlogSlugs} />
            </Suspense>
            <main>{children}</main>
          </InternalQueryProvider>
        </I18nProvider>
      </body>
    </html>
  );
}
