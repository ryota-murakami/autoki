"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { buttonVariants } from "@/components/ui/button";
import type { Locale } from "@/lib/i18n/messages";
import {
  blogShareCopy,
  canUseMobileShare,
  type BlogShareService,
  type BlogShareTarget,
} from "@/lib/blog/share";
import { cn } from "@/lib/utils";

/** How long the "copied" label stays before the button returns to idle. */
const COPIED_MS = 2000;

const iconButtonClass = cn(
  buttonVariants({ variant: "outline" }),
  // `sm:px-0` cancels the outline size's `sm:px-5`, which would crush the icon at 44px.
  "h-11 w-11 shrink-0 px-0 sm:px-0 text-slate-700 hover:text-emerald-700 dark:text-slate-200 dark:hover:text-emerald-300",
);

/**
 * Icon row that shares one diary article.
 *
 * {@link BlogArticleView} renders this under the create link on `/blog/[slug]`
 * and `/en/blog/[slug]`. The hrefs are already encoded. This component only
 * adds the copy button and, on a phone, the system share sheet.
 *
 * @param pageUrl - Canonical article URL. This is what copy and the share sheet send.
 * @param title - Post title passed to `navigator.share`.
 * @param locale - Chooses the accessible names. LINE is already filtered out of `targets`.
 * @param targets - Service links from {@link blogShareTargets}.
 * @example
 * ```tsx
 * <BlogShare pageUrl={pageUrl} title={post.title} locale="ja" targets={targets} />
 * ```
 */
export function BlogShare({
  pageUrl,
  title,
  locale,
  targets,
}: {
  pageUrl: string;
  title: string;
  locale: Locale;
  targets: BlogShareTarget[];
}) {
  const copy = blogShareCopy(locale);
  const [copied, setCopied] = useState(false);
  const resetTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const canMobileShare = useSyncExternalStore(
    subscribeMobileShare,
    mobileShareSnapshot,
    mobileShareServerSnapshot,
  );

  useEffect(() => {
    return () => {
      if (resetTimer.current !== null) clearTimeout(resetTimer.current);
    };
  }, []);

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(pageUrl);
    } catch {
      // Clipboard can fail outside a secure context. Leave the idle icon in place.
      return;
    }
    setCopied(true);
    if (resetTimer.current !== null) clearTimeout(resetTimer.current);
    resetTimer.current = setTimeout(() => setCopied(false), COPIED_MS);
  };

  const shareNative = async () => {
    try {
      await navigator.share({ title, url: pageUrl });
    } catch {
      // Dismissing the sheet rejects. That is not a failed page.
    }
  };

  return (
    <section className="mt-8 border-t border-slate-200 pt-6 dark:border-slate-800">
      <h2 className="text-sm font-medium text-slate-600 dark:text-slate-300">{copy.groupLabel}</h2>
      <ul className="mt-3 grid w-fit grid-cols-4 gap-3">
        {targets.map((target) => {
          const label = serviceLabel(copy, target.service);
          return (
            <li key={target.service}>
              <a
                href={target.href}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`${label}${copy.opensInNewTab}`}
                title={label}
                className={iconButtonClass}
              >
                <BrandIcon service={target.service} />
              </a>
            </li>
          );
        })}
        <li>
          <button
            type="button"
            onClick={copyLink}
            aria-label={copied ? copy.copied : copy.copy}
            title={copied ? copy.copied : copy.copy}
            className={iconButtonClass}
          >
            {copied ? <CheckIcon /> : <CopyIcon />}
          </button>
        </li>
        {canMobileShare ? (
          <li>
            {/* Phones and tablets only. A desktop browser keeps the service icons. */}
            <button
              type="button"
              onClick={shareNative}
              aria-label={copy.native}
              title={copy.native}
              className={iconButtonClass}
            >
              <NativeShareIcon />
            </button>
          </li>
        ) : null}
      </ul>
      {/* The button name also changes. This chip is the part a person can see. */}
      {copied ? (
        <p
          role="status"
          className="mt-3 inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-3 py-2 text-sm font-medium text-white"
        >
          <CheckIcon />
          {copy.copied}
        </p>
      ) : null}
    </section>
  );
}

function subscribeMobileShare() {
  return () => {};
}

/**
 * Client snapshot for the mobile share button.
 *
 * The share sheet does not appear or disappear during a visit, so there is
 * nothing to subscribe to. The server snapshot stays false and the first HTML
 * omits the button.
 */
function mobileShareSnapshot(): boolean {
  return canUseMobileShare({
    share: typeof navigator.share === "function",
    userAgent: navigator.userAgent,
    maxTouchPoints: navigator.maxTouchPoints ?? 0,
  });
}

function mobileShareServerSnapshot(): boolean {
  return false;
}

function serviceLabel(
  copy: ReturnType<typeof blogShareCopy>,
  service: BlogShareService,
): string {
  switch (service) {
    case "x":
      return copy.x;
    case "bluesky":
      return copy.bluesky;
    case "reddit":
      return copy.reddit;
    case "hackerNews":
      return copy.hackerNews;
    case "instapaper":
      return copy.instapaper;
    case "hatena":
      return copy.hatena;
    case "line":
      return copy.line;
  }
}

function BrandIcon({ service }: { service: BlogShareService }) {
  switch (service) {
    case "x":
      return (
        <FillIcon>
          <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
        </FillIcon>
      );
    case "bluesky":
      return (
        <FillIcon>
          <path d="M12 10.8c-1.087-2.114-4.046-6.053-6.798-7.995C2.566.944 1.561 1.266 1.561 3.41c0 .441.254 3.708.419 4.244.545 1.76 2.48 2.348 4.232 2.066-2.55.38-4.806 1.29-1.844 4.57 3.161 3.5 4.56-.87 6.632-3.39.387.462.78.904 1.19 1.318.41-.414.803-.856 1.19-1.318 2.072 2.52 3.47 6.89 6.632 3.39 2.962-3.28.706-4.19-1.844-4.57 1.752.282 3.687-.306 4.232-2.066.165-.536.419-3.803.419-4.244 0-2.144-1.005-2.466-3.641-.605C16.046 4.747 13.087 8.686 12 10.8" />
        </FillIcon>
      );
    case "reddit":
      return (
        <FillIcon>
          <path
            fillRule="evenodd"
            d="M12 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0zm5.01 4.744c.688 0 1.25.561 1.25 1.249a1.25 1.25 0 0 1-2.498.056l-2.597-.547-.8 3.747c1.824.07 3.48.632 4.674 1.488.308-.309.73-.491 1.207-.491.968 0 1.754.786 1.754 1.754 0 .716-.435 1.333-1.01 1.614a3.111 3.111 0 0 1 .042.52c0 2.694-3.13 4.87-7.004 4.87-3.874 0-7.004-2.176-7.004-4.87 0-.183.015-.366.043-.534A1.748 1.748 0 0 1 4.028 12c0-.968.786-1.754 1.754-1.754.463 0 .898.196 1.207.49 1.207-.883 2.878-1.43 4.744-1.487l.885-4.182a.342.342 0 0 1 .14-.197.35.35 0 0 1 .238-.042l2.906.617a1.214 1.214 0 0 1 1.108-.701zM9.25 12C8.561 12 8 12.562 8 13.25c0 .687.561 1.248 1.25 1.248.687 0 1.248-.561 1.248-1.249 0-.688-.561-1.249-1.249-1.249zm5.5 0c-.687 0-1.248.561-1.248 1.25 0 .687.561 1.248 1.249 1.248.688 0 1.249-.561 1.249-1.249 0-.687-.562-1.249-1.25-1.249zm-5.466 3.99a.327.327 0 0 0-.231.094.33.33 0 0 0 0 .463c.842.842 2.484.913 2.961.913.477 0 2.105-.056 2.961-.913a.361.361 0 0 0 .029-.463.33.33 0 0 0-.464 0c-.547.533-1.684.73-2.512.73-.828 0-1.979-.196-2.512-.73a.326.326 0 0 0-.232-.095z"
          />
        </FillIcon>
      );
    case "hackerNews":
      return (
        <FillIcon>
          <path d="M6.2 4h2.5l3.3 6.3L15.3 4h2.5l-4.6 8.4V20h-2.4v-7.6L6.2 4z" />
        </FillIcon>
      );
    case "instapaper":
      return (
        <FillIcon>
          <path d="M7 2.8h10A1.6 1.6 0 0 1 18.6 4.4v16.4l-6.6-3.7-6.6 3.7V4.4A1.6 1.6 0 0 1 7 2.8z" />
        </FillIcon>
      );
    case "hatena":
      return (
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" className="h-[18px] w-[18px]">
          <text
            x="12"
            y="17"
            textAnchor="middle"
            fontSize="15"
            fontWeight="700"
            fill="currentColor"
            fontFamily="ui-sans-serif, system-ui, sans-serif"
          >
            B!
          </text>
        </svg>
      );
    case "line":
      return (
        <FillIcon>
          <path d="M12 3.2C7.2 3.2 3.4 6.5 3.4 10.6c0 2.3 1.3 4.4 3.4 5.7-.1.7-.4 2-1.2 2.8 1.4-.2 2.8-.8 3.7-1.5.8.2 1.7.4 2.7.4 4.8 0 8.6-3.3 8.6-7.4S16.8 3.2 12 3.2z" />
        </FillIcon>
      );
  }
}

function FillIcon({ children }: { children: ReactNode }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" className="h-[18px] w-[18px]">
      <g fill="currentColor">{children}</g>
    </svg>
  );
}

/** Two overlapping pages. Shown until the canonical URL is on the clipboard. */
function CopyIcon() {
  return (
    <StrokeIcon>
      <rect width="14" height="14" x="8" y="8" rx="2" ry="2" />
      <path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2" />
    </StrokeIcon>
  );
}

/** Check mark swapped in for {@link COPIED_MS} after a successful copy. */
function CheckIcon() {
  return (
    <StrokeIcon>
      <path d="M20 6 9 17l-5-5" />
    </StrokeIcon>
  );
}

/** Arrow leaving a tray. Opens the device share sheet on a phone. */
function NativeShareIcon() {
  return (
    <StrokeIcon>
      <path d="M12 16V4" />
      <path d="m8 8 4-4 4 4" />
      <path d="M6 12v7a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1v-7" />
    </StrokeIcon>
  );
}

function StrokeIcon({ children }: { children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-[18px] w-[18px]"
    >
      {children}
    </svg>
  );
}
