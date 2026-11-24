"use client";

import { useEffect } from "react";
import type { AnalyticsType } from "@/lib/analytics-types";
import {
  answerFunnelKey,
  claimAnswerFunnelStep,
  isCreateValidationReason,
  createEngagementScheduler,
  createPageViewDeduper,
  pageViewDeduper,
  INTERNAL_CLIENT_HEADER,
  INTERNAL_STORAGE_KEY,
  REF_COOKIE_NAME,
  REF_STORAGE_KEY,
  referrerHost,
  resolveStoredInternalFlag,
  resolveVisitRef,
  isUntrackedDocumentPath,
  sanitizePath,
  sanitizeUtm,
  sanitizeVisitorId,
  shouldScheduleEngagement,
  UTM_STORAGE_KEY,
  utmFromSearchParams,
  VISITOR_CLIENT_HEADER,
  VISITOR_COOKIE_NAME,
  VISITOR_STORAGE_KEY,
  type UtmFields,
} from "@/lib/analytics-shared";

const engagementDeduper = createPageViewDeduper();
const answerFunnelSeen = new Set<string>();
const createFunnelSeen = new Set<string>();

export type CreateFunnelType =
  | "create_title_input"
  | "create_date_pick"
  | "create_time_change"
  | "create_submit_invalid";

/**
 * Keep the `?internal=1` visit after the query is gone.
 *
 * {@link trackClientEvent} calls this on every beacon. Create, answer, and
 * confirm fetches call it again via {@link analyticsRequestHeaders} so a
 * server event sees the same flag as the page view. `?internal=0` clears it.
 *
 * @returns Whether this browser should be stored as internal traffic.
 * @example
 * ```ts
 * rememberInternalVisit();
 * ```
 */
export function rememberInternalVisit(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const flag = new URLSearchParams(window.location.search).get("internal");
    const next = resolveStoredInternalFlag(
      window.localStorage.getItem(INTERNAL_STORAGE_KEY),
      flag,
    );
    // `0` must remove a flag left by an earlier page in this browser.
    if (flag === "0") window.localStorage.removeItem(INTERNAL_STORAGE_KEY);
    else if (next === "1") window.localStorage.setItem(INTERNAL_STORAGE_KEY, "1");
    return next === "1";
  } catch {
    return false;
  }
}

/**
 * Headers that carry the anonymous id and the internal flag onto an API call.
 *
 * The create form, the answer form, and the confirm button call this.
 * Server routes read them when the HttpOnly cookie was not on the request.
 * A normal visit sends only `Content-Type` plus the visitor id.
 *
 * @param base - Headers the request already needs, such as `Content-Type`.
 * @returns Headers safe to pass to `fetch`.
 * @example
 * ```ts
 * fetch("/api/events", { headers: analyticsRequestHeaders({ "Content-Type": "application/json" }) });
 * ```
 */
export function analyticsRequestHeaders(
  base?: Record<string, string>,
): Record<string, string> {
  const headers: Record<string, string> = { ...base };
  const visitorId = getOrCreateVisitorId();
  if (visitorId) headers[VISITOR_CLIENT_HEADER] = visitorId;
  // Absent means a normal visit. Do not send `0`, which the server ignores.
  if (rememberInternalVisit()) headers[INTERNAL_CLIENT_HEADER] = "1";
  return headers;
}

/**
 * Read or mint an anonymous first-party visitor id (localStorage + cookie).
 *
 * Triggered on every client analytics call. The id is random, not derived
 * from IP/UA/email, and is sent with events so `/api/analytics/summary`
 * can count unique visitors.
 *
 * @returns A {@link sanitizeVisitorId}-valid id, or null if crypto is unavailable.
 * @example
 * ```ts
 * const id = getOrCreateVisitorId();
 * ```
 */
export function getOrCreateVisitorId(): string | null {
  if (typeof window === "undefined") return null;

  try {
    const stored =
      sanitizeVisitorId(window.localStorage.getItem(VISITOR_STORAGE_KEY)) ??
      sanitizeVisitorId(readCookie(VISITOR_COOKIE_NAME));
    if (stored) {
      persistVisitorId(stored);
      return stored;
    }

    const created = window.crypto.randomUUID();
    persistVisitorId(created);
    return created;
  } catch {
    try {
      return window.crypto.randomUUID();
    } catch {
      return null;
    }
  }
}

/** Screens that hold an organizer share control for the answer link. */
export const SHARE_CLICK_PLACEMENTS = ["created", "results", "confirm"] as const;

export type ShareClickPlacement = (typeof SHARE_CLICK_PLACEMENTS)[number];

/** Buttons that send the answer link. Native share is `native`, not the URL's `webshare`. */
export const SHARE_CLICK_CHANNELS = ["copy", "line", "x", "native"] as const;

export type ShareClickChannel = (typeof SHARE_CLICK_CHANNELS)[number];

/**
 * Record that the organizer pressed a share control for the answer link.
 *
 * The created page, the results page, and the zero-answer nudge call this.
 * LINE, X, and the device sheet on the decided-time card call it with
 * placement `confirm`. The paste on that card stays `confirm_share_copy`
 * and must not call this, so one copy is not two counters.
 *
 * @param input.eventId - Public event id. Omitted when the path has none.
 * @param input.placement - Which screen held the button.
 * @param input.channel - Which button. The device sheet is `native`.
 * @param input.path - Locale event path. A query is dropped before it is stored.
 * @returns Nothing. A failed beacon is ignored.
 * @example
 * ```ts
 * trackShareClick({ eventId: "abc", placement: "results", channel: "copy", path: "/e/abc" });
 * ```
 */
export function trackShareClick(input: {
  eventId?: string | null;
  placement: ShareClickPlacement;
  channel: ShareClickChannel;
  path?: string;
}): void {
  trackClientEvent("share_click", {
    placement: input.placement,
    channel: input.channel,
    ...(input.eventId ? { eventId: input.eventId } : {}),
    ...(input.path ? { path: input.path } : {}),
  });
}

/**
 * POST an analytics event from the browser without blocking the UI.
 *
 * `page_view` is short-window deduped via {@link pageViewDeduper} so
 * re-renders, effect dependency churn, and Strict Mode remounts record
 * one row per real navigation.
 *
 * @param type - Event name from {@link AnalyticsType}.
 * @param metadata - Optional path and extra fields (no PII).
 * @example
 * ```ts
 * trackClientEvent("page_view", { path: "/" });
 * ```
 */
export function trackClientEvent(
  type: AnalyticsType,
  metadata?: Record<string, unknown>,
): void {
  if (typeof window === "undefined") return;
  // Store `?internal=1` before dedupe, so a dropped remount still keeps the flag.
  rememberInternalVisit();

  const path =
    sanitizePath(metadata?.path) ?? sanitizePath(window.location.pathname);
  // The agent file is not a screen. Drop the event before cookies or beacons.
  if (
    path &&
    isUntrackedDocumentPath(path) &&
    (type === "page_view" || type === "page_engage")
  ) {
    return;
  }
  // Persist before dedupe so a dropped remount still keeps the launch ref.
  const ref = rememberVisitRef();
  if (type === "page_view") {
    if (!path || !pageViewDeduper.shouldRecord(path)) return;
  }

  const visitorId = getOrCreateVisitorId();
  const host = referrerHost(document.referrer, window.location.origin);
  const utm = readSessionUtm();

  const body: Record<string, unknown> = {
    type,
    visitorId,
    metadata: {
      ...metadata,
      path: path ?? metadata?.path,
      ...(utm?.source ? { utmSource: utm.source } : {}),
      ...(utm?.medium ? { utmMedium: utm.medium } : {}),
      ...(utm?.campaign ? { utmCampaign: utm.campaign } : {}),
      ...(ref ? { ref } : {}),
    },
  };
  if (host) {
    (body.metadata as Record<string, unknown>).referrer = `https://${host}`;
  }

  fetch("/api/analytics", {
    method: "POST",
    headers: analyticsRequestHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify(body),
    keepalive: true,
  }).catch(() => undefined);
}

/**
 * Record one answer-page step, at most once per tab for this event.
 *
 * {@link SharePageClient} calls this the first time a new participant types
 * a name, marks a slot, or presses submit and fails validation. Later taps
 * and a refresh in the same tab must not add another row. Bot and internal
 * traffic are still dropped later by the summary, the same as other events.
 * The display name itself is never sent.
 *
 * @param type - Funnel event. Not a page view.
 * @param eventId - Public event id.
 * @param metadata - Extra fields such as `reason`. No name, no email.
 * @example
 * ```ts
 * trackAnswerStepOnce("answer_submit_invalid", "abc", { reason: "name_required" });
 * ```
 */
export function trackAnswerStepOnce(
  type: "answer_slot_pick" | "answer_name_input" | "answer_submit_invalid",
  eventId: string,
  metadata?: Record<string, unknown>,
): void {
  if (typeof window === "undefined") return;
  const reason = typeof metadata?.reason === "string" ? metadata.reason : "";
  const key = answerFunnelKey(type, eventId, reason);
  const storageKey = `autoki_funnel:${key}`;

  try {
    // A reload in this tab already counted the step.
    if (window.sessionStorage.getItem(storageKey) === "1") {
      answerFunnelSeen.add(key);
      return;
    }
  } catch {
    // Private mode can block storage. The in-memory set still dedupes this load.
  }

  if (!claimAnswerFunnelStep(answerFunnelSeen, key)) return;

  try {
    window.sessionStorage.setItem(storageKey, "1");
  } catch {
    // The row is still worth sending once for this page load.
  }

  trackClientEvent(type, { eventId, ...metadata });
}

/**
 * Record one create-form step, at most once per page load.
 *
 * The create form calls this the first time a title is typed, a date is
 * picked, a time range changes, or submit fails validation. Another
 * keystroke in the same visit does not send a second row. A different
 * validation reason does. Bot and internal traffic are still dropped later
 * by the summary, the same as {@link trackAnswerStepOnce}. The title text
 * is never sent.
 *
 * @param type - Funnel event. Not a page view.
 * @param metadata - Extra fields such as `reason`. No title text.
 * @example
 * ```ts
 * trackCreateStepOnce("create_submit_invalid", { reason: "title_required" });
 * ```
 */
export function trackCreateStepOnce(
  type: CreateFunnelType,
  metadata?: Record<string, unknown>,
): void {
  if (typeof window === "undefined") return;
  // Same guard as the form, so a stray caller cannot count a rate limit.
  if (type === "create_submit_invalid") {
    const reason = typeof metadata?.reason === "string" ? metadata.reason : "";
    if (!isCreateValidationReason(reason)) return;
  }
  const reason = typeof metadata?.reason === "string" ? metadata.reason : "";
  const path = sanitizePath(window.location.pathname) ?? "";
  const key = answerFunnelKey(type, path, reason);
  // The set lives for this page load. A reload starts empty.
  if (!claimAnswerFunnelStep(createFunnelSeen, key)) return;
  trackClientEvent(type, metadata);
}

/**
 * Track a page view once when `path` changes (safe hook; does not fire on render).
 *
 * Prefer {@link PageViewTracker} in the root layout. This hook exists so
 * callers never accidentally record on every render the way the old
 * render-time helper did.
 *
 * @param path - Pathname to record.
 * @param metadata - Extra fields merged into the event.
 * @example
 * ```ts
 * usePageView("/create");
 * ```
 */
export function usePageView(
  path: string,
  metadata?: Record<string, unknown>,
): void {
  useEffect(() => {
    return trackPageView(path, metadata);
    // metadata is intentionally omitted so inline objects cannot re-fire.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- path is the navigation key
  }, [path]);
}

/**
 * Record one page view and arm the engagement beacon for that path.
 *
 * {@link PageViewTracker} and {@link usePageView} call this on navigation.
 * The beacon is a separate `page_engage` event: it fires after the page
 * stays visible, or on the first trusted scroll / click / key press.
 * The returned function cancels a pending beacon when the path changes.
 *
 * @param path - Pathname to record.
 * @param metadata - Extra fields merged into the page view only.
 * @returns Cleanup that drops listeners and the visible-time timer.
 * @example
 * ```ts
 * const stop = trackPageView("/");
 * ```
 */
export function trackPageView(
  path: string,
  metadata?: Record<string, unknown>,
): () => void {
  // Skip before the engagement listeners exist. The text response has no UI.
  if (isUntrackedDocumentPath(path)) return () => undefined;
  trackClientEvent("page_view", { path, ...metadata });
  return scheduleEngagementBeacon(path);
}

/**
 * Send at most one `page_engage` after real attention on this path.
 *
 * Skips webdriver and known bot user agents. A hidden document (prerender,
 * background tab) does not start the visible-time clock. Fetch uses
 * `keepalive` via {@link trackClientEvent}, same as other first-party events.
 * No new cookie is written.
 *
 * @param path - Pathname for the beacon. Query strings are stripped.
 * @returns Cleanup for the timer and input listeners.
 * @example
 * ```ts
 * const stop = scheduleEngagementBeacon("/");
 * ```
 */
export function scheduleEngagementBeacon(path: string): () => void {
  if (typeof window === "undefined") return () => undefined;
  const safePath = sanitizePath(path);
  if (!safePath) return () => undefined;
  // Automation and preview fetchers that run JS must not look engaged.
  if (
    !shouldScheduleEngagement({
      webdriver: navigator.webdriver === true,
      userAgent: navigator.userAgent,
    })
  ) {
    return () => undefined;
  }

  const scheduler = createEngagementScheduler();
  let timer: number | null = null;
  let stopped = false;

  const clearTimer = () => {
    if (timer !== null) {
      window.clearTimeout(timer);
      timer = null;
    }
  };

  const removeListeners = () => {
    document.removeEventListener("pointerdown", onInteract, listenerOptions);
    document.removeEventListener("keydown", onInteract, listenerOptions);
    window.removeEventListener("scroll", onInteract, listenerOptions);
    document.removeEventListener("visibilitychange", onVisibility);
  };

  const send = () => {
    if (stopped) return;
    stopped = true;
    clearTimer();
    removeListeners();
    // Strict Mode can arm two timers; the second send inside the window is dropped.
    if (!engagementDeduper.shouldRecord(safePath)) return;
    trackClientEvent("page_engage", { path: safePath });
  };

  const armTimer = () => {
    clearTimer();
    const decision = scheduler.onVisibility(
      document.visibilityState === "visible",
      Date.now(),
    );
    if (decision === "send") {
      send();
      return;
    }
    if (decision !== "wait") return;
    const delay = scheduler.msUntilVisibleSend(Date.now());
    if (delay === null) return;
    timer = window.setTimeout(() => {
      timer = null;
      const next = scheduler.onVisibility(
        document.visibilityState === "visible",
        Date.now(),
      );
      if (next === "send") {
        send();
        return;
      }
      // Browsers sometimes fire the timer a millisecond early. Arm the rest.
      const remaining = scheduler.msUntilVisibleSend(Date.now());
      if (next === "wait" && remaining !== null && remaining > 0) armTimer();
    }, delay);
  };

  function onInteract(event: Event) {
    // Synthetic events from the page itself are not a person.
    if (!event.isTrusted) return;
    if (scheduler.onInteraction() !== "send") return;
    send();
  }

  function onVisibility() {
    armTimer();
  }

  const listenerOptions = { passive: true, capture: true } as const;
  document.addEventListener("pointerdown", onInteract, listenerOptions);
  document.addEventListener("keydown", onInteract, listenerOptions);
  window.addEventListener("scroll", onInteract, listenerOptions);
  document.addEventListener("visibilitychange", onVisibility);
  armTimer();

  return () => {
    stopped = true;
    clearTimer();
    removeListeners();
  };
}

/**
 * Keep the landing URL's UTM tags for later page views in this tab.
 *
 * Called from {@link trackClientEvent}. A later navigation without query
 * params still attributes the session.
 *
 * @returns Sanitized tags, or null for a direct visit.
 */
function readSessionUtm(): UtmFields | null {
  try {
    const fromUrl = utmFromSearchParams(new URLSearchParams(window.location.search));
    if (fromUrl) {
      window.sessionStorage.setItem(UTM_STORAGE_KEY, JSON.stringify(fromUrl));
      return fromUrl;
    }
    const raw = window.sessionStorage.getItem(UTM_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { source?: unknown; medium?: unknown; campaign?: unknown };
    const stored = {
      source: sanitizeUtm(parsed.source),
      medium: sanitizeUtm(parsed.medium),
      campaign: sanitizeUtm(parsed.campaign),
    };
    if (!stored.source && !stored.medium && !stored.campaign) return null;
    return stored;
  } catch {
    return null;
  }
}

/**
 * Remember `?ref=` or a Product Hunt referrer for this tab.
 *
 * {@link trackClientEvent} calls this on every event. The value is also
 * written to a session cookie so a later create/submit request can store
 * the same ref without the query still being on the URL.
 *
 * @returns The ref for this visit, or null for ordinary traffic.
 * @example
 * ```ts
 * rememberVisitRef();
 * ```
 */
export function rememberVisitRef(): string | null {
  if (typeof window === "undefined") return null;

  try {
    const fromUrl = new URLSearchParams(window.location.search).get("ref");
    const fromReferrer = referrerHost(document.referrer, window.location.origin);
    const stored = window.sessionStorage.getItem(REF_STORAGE_KEY);
    const ref = resolveVisitRef([fromUrl, stored], fromReferrer);
    if (!ref) return null;
    window.sessionStorage.setItem(REF_STORAGE_KEY, ref);
    const secure = window.location.protocol === "https:" ? "; Secure" : "";
    // Session cookie: a new browser session is not still the launch visit.
    document.cookie = `${REF_COOKIE_NAME}=${ref}; Path=/; SameSite=Lax${secure}`;
    return ref;
  } catch {
    return null;
  }
}

function persistVisitorId(id: string): void {
  window.localStorage.setItem(VISITOR_STORAGE_KEY, id);
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${VISITOR_COOKIE_NAME}=${id}; Path=/; Max-Age=31536000; SameSite=Lax${secure}`;
}

function readCookie(name: string): string | null {
  const parts = document.cookie.split("; ");
  for (const part of parts) {
    if (part.startsWith(`${name}=`)) return part.slice(name.length + 1);
  }
  return null;
}
