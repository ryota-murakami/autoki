"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Whether a scroller hides part of its content.
 *
 * {@link HorizontalScroll} calls this after layout. A 1px subpixel gap
 * is not enough to ask someone to scroll.
 *
 * @param scrollWidth - `scrollWidth` of the scroller.
 * @param clientWidth - `clientWidth` of the scroller.
 * @returns True when a horizontal swipe reveals more.
 * @example
 * ```ts
 * showsHorizontalScrollHint(480, 390);
 * ```
 */
export function showsHorizontalScrollHint(scrollWidth: number, clientWidth: number): boolean {
  return scrollWidth - clientWidth > 1;
}

/**
 * Horizontal scroller with an edge fade and a hint while content overflows.
 *
 * The answer grid, results heatmap, and per-person table use this on
 * phones, where four or more dates clip the last column and the scrollbar
 * is easy to miss. The hint stays hidden when every column already fits.
 *
 * @param hint - Short label such as 横にスクロール. Shown only while overflowing.
 * @param className - Overflow classes for the scroller. Include `overflow-y-hidden`.
 * @param children - The wide table.
 * @example
 * ```tsx
 * <HorizontalScroll hint="横にスクロール" className="overflow-x-auto overflow-y-hidden">
 *   <table />
 * </HorizontalScroll>
 * ```
 */
export function HorizontalScroll({
  hint,
  className,
  children,
}: {
  hint: string;
  className?: string;
  children: ReactNode;
}) {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [overflowing, setOverflowing] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;

    const measure = () => {
      const overflows = showsHorizontalScrollHint(el.scrollWidth, el.clientWidth);
      setOverflowing(overflows);
      // Fade only the edge that still hides columns.
      setCanScrollRight(
        overflows && el.scrollLeft + el.clientWidth < el.scrollWidth - 1,
      );
    };

    measure();
    el.addEventListener("scroll", measure, { passive: true });
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    for (const child of el.children) observer.observe(child);
    return () => {
      el.removeEventListener("scroll", measure);
      observer.disconnect();
    };
  }, [children]);

  return (
    <div className="min-w-0">
      <div className="relative min-w-0">
        <div ref={scrollerRef} className={className}>
          {children}
        </div>
        {canScrollRight ? (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 right-0 w-8 bg-gradient-to-l from-white to-transparent dark:from-slate-950"
          />
        ) : null}
      </div>
      {overflowing ? (
        <p
          className="mt-1 text-center text-[11px] font-medium text-slate-500 dark:text-slate-400"
          data-scroll-hint=""
        >
          {hint}
        </p>
      ) : null}
    </div>
  );
}

/** Class pair so `overflow-x: auto` does not grow a vertical scrollbar. */
export function horizontalScrollClass(extra?: string): string {
  return cn("overflow-x-auto overflow-y-hidden overscroll-x-contain", extra);
}
