"use client";

import { Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useI18n } from "@/lib/i18n/provider";
import { CreateRecentCopy } from "@/components/create-recent-copy";
import { RecreateConfirmDialog, RecreateHint } from "@/components/recreate-hint";
import { EditCandidates } from "@/components/candidate-slots-editor";
import { InternalLink } from "@/components/internal-link";
import { PageGuide } from "@/components/page-guide";
import { TemplateQuickStart } from "@/components/template-quick-start";
import { analyticsRequestHeaders, trackClientEvent, trackCreateStepOnce } from "@/lib/analytics-client";
import { isCreateValidationReason } from "@/lib/analytics-shared";
import { SettingSwitch } from "@/components/setting-switch";
import { TimezoneSelect } from "@/components/timezone-select";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { DateField, DateRangeField } from "@/components/date-picker";
import { RangeDayExcludes } from "@/components/range-day-excludes";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { buildCandidatePreview } from "@/lib/candidate-preview";
import {
  createCandidateDaySpan,
  datesCoveredByStickyBar,
  datetimesForSubmit,
  filledCreateCandidateDays,
  nextComposerDefault,
  normalizeCreateRange,
} from "@/lib/create-dates";
import { submitCreateEvent } from "@/lib/create-flight";
import {
  clearCreateDraft,
  createDraftIsMeaningful,
  hasExplicitCreatePrefill,
  readCreateDraft,
  writeCreateDraft,
  type CreateDraftFields,
} from "@/lib/create-draft";
import { readCreatedEvents, rememberCreatedEvent, type CreatedEventRecord } from "@/lib/created-events";
import {
  createSeedFromPublicEvent,
  parseCreatePrefill,
  seedKeepingUpcomingDays,
  type CreateFormSeed,
} from "@/lib/create-prefill";
import { isParticipantCreateWelcome } from "@/lib/share-links";
import { readEventDraft } from "@/lib/event-draft";
import { daysInsideRange } from "@/lib/range-excludes";
import {
  hiddenAnswerImpact,
  previewEditGrid,
  type EventEditView,
} from "@/lib/event-edit";
import { resolveOccasionTemplate } from "@/lib/occasions/dates";
import { templateQuickStart } from "@/lib/template-chips";
import {
  initialOrganizerTimezone,
  shouldRevealTimezone,
} from "@/lib/create-timezone";
import { carryInternalFlag, createdRedirectFromPage, eventPath } from "@/lib/i18n/paths";
import {
  readOrganizerKey,
  recreateEditHref,
  recreateHintEvent,
  recreateMatchByTitle,
  rememberOrganizerKey,
} from "@/lib/recreate-hint";
import { formatCreateCandidatePeriod, formatLocalizedDate } from "@/lib/dates";
import {
  MAX_FIXED_BLOCKS,
  readFixedBlocks,
  serializeFixedBlocks,
} from "@/lib/fixed-attendance";
import { labelForZone } from "@/lib/time-diff/cities";
import {
  addCalendarDays,
  calendarDateInTimeZone,
  createSlotFailure,
  defaultCreateDate,
  defaultTimeEndMinutes,
  detectTimezone,
  formatClockMinutes,
  editSpecificDayChoices,
  getDefaultDateRange,
  listHalfHourMinutes,
  specificDayChoices,
  SLOT_DURATION_MINUTES,
  type DateMode,
  type EventSlotConfig,
} from "@/lib/slots";

/**
 * Map a create-API error code onto the locale string.
 *
 * {@link CreateEventForm} calls this for the client check and the response.
 * Unknown codes stay on the generic failure.
 *
 * @param code - `dates_required`, `window_too_short`, `times_passed`, or another API code.
 * @param errors - Locale strings from the create form.
 * @returns The sentence to show above the submit button.
 */
function createErrorText(
  code: string,
  errors: {
    titleRequired: string;
    datesRequired: string;
    timeInvalid: string;
    windowTooShort: string;
    timesPassed: string;
    answersExist: string;
    titleTooLong: string;
    tooMany: string;
    rateLimited: string;
    generic: string;
  },
): string {
  if (code === "title_required") return errors.titleRequired;
  if (code === "dates_required") return errors.datesRequired;
  if (code === "time_invalid") return errors.timeInvalid;
  if (code === "window_too_short") return errors.windowTooShort;
  if (code === "times_passed") return errors.timesPassed;
  if (code === "answers_exist") return errors.answersExist;
  if (code === "title_too_long") return errors.titleTooLong;
  if (code === "too_many") return errors.tooMany;
  if (code === "rate_limited") return errors.rateLimited;
  return errors.generic;
}

type EventEditForm = EventEditView & {
  eventId: string;
  organizerKey: string;
};

/**
 * Compact list of the grid the form would save.
 *
 * Shown above the submit button on create and on edit so a wrong slot
 * length is visible before a second event gets created.
 */
function CandidateGridPreview({
  lead,
  empty,
  error,
  keys,
  durationByKey,
  durationMinutes,
}: {
  lead: string;
  /** Shown when the form has no slot yet. Attendance uses a different sentence. */
  empty: string;
  error: string | null;
  keys: string[];
  /** Start-only keys, such as a 09:00–11:00 attendance block, need their length here. */
  durationByKey?: Record<string, number>;
  /** Schedule slots share one length, so `10:00` prints as `10:00–12:00`. */
  durationMinutes?: number;
}) {
  const { t, locale, format: fmt } = useI18n();
  if (error) {
    return (
      <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-950 dark:bg-amber-950/40 dark:text-amber-100">
        {error}
      </p>
    );
  }
  if (keys.length === 0) {
    return (
      <p className="rounded-xl bg-slate-50 px-4 py-3 text-sm leading-6 text-slate-600 dark:bg-slate-900 dark:text-slate-300">
        {empty}
      </p>
    );
  }
  const preview = buildCandidatePreview(keys, { durationByKey, durationMinutes });
  return (
    <div className="rounded-xl border border-emerald-200 bg-emerald-50/80 px-4 py-3 dark:border-emerald-900 dark:bg-emerald-950/40">
      <p className="text-sm font-semibold text-emerald-950 dark:text-emerald-50">{lead}</p>
      <p
        className="mt-1 text-sm font-medium text-emerald-800 dark:text-emerald-200"
        aria-live="polite"
      >
        {fmt(t.create.form.previewCount, { days: preview.dayCount, count: preview.slotCount })}
      </p>
      <ul className="mt-2 space-y-1.5">
        {preview.days.map((day) => (
          <li key={day.date} className="text-sm leading-6 text-slate-700 dark:text-slate-200">
            <span className="font-medium">{formatLocalizedDate(day.date, locale)}</span>
            <span className="mt-0.5 block text-slate-600 dark:text-slate-300">
              {day.times.join(" · ")}
              {day.hiddenTimes > 0
                ? ` · ${fmt(t.create.form.previewMoreTimes, { count: day.hiddenTimes })}`
                : ""}
            </span>
          </li>
        ))}
      </ul>
      {preview.hiddenDays > 0 ? (
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
          {fmt(t.create.form.previewMoreDays, { count: preview.hiddenDays })}
        </p>
      ) : null}
    </div>
  );
}

/** Browser zone does not change during a visit, so nothing needs to re-subscribe. */
function subscribeBrowserTimezone() {
  return () => {};
}

/**
 * Zone used while the page is still the server render.
 *
 * UTC is not a visitor. {@link initialOrganizerTimezone} turns it into Tokyo
 * until {@link useSyncExternalStore} swaps in the browser zone.
 */
function serverTimezoneSnapshot() {
  return "UTC";
}

/** One restore beacon per page load, including a Strict Mode remount. */
const createDraftRestoreSeen = new Set<string>();

/**
 * Event creation form: range × slots, specific days, or individual datetimes.
 *
 * The time zone starts as the creator's browser zone and the picker stays
 * closed. A time-difference link (`?tz=` / `?with=`) opens it. The browser
 * zone comes from {@link useSyncExternalStore} so the UTC server render
 * does not stick Tokyo onto a creator who lives somewhere else.
 *
 * On success, {@link useRouter} replaces to `/e/:id/created?key=` so a
 * refresh still shows the share and results links.
 *
 * Pass `edit` to save onto an existing id. That path does not read the URL,
 * so the edit page does not suspend on {@link useSearchParams}.
 *
 * Pass `search` to skip the URL read. Tests and the `from` fetch use that.
 * `seed` is the public event copied from `?from=`. Null keeps a blank form.
 * Days before today in that event's zone are dropped. A blank visit shows
 * use-case chips. `now` fixes their season, and that same clock, in tests.
 * `?template=` fills the form and hides the chips.
 * `recentEvents` is the on-device history for tests. The page omits it and
 * {@link CreateRecentCopy} reads this browser. `recentTimeZone` fixes the
 * created-day label in tests. `recentOrganizerKeys` is the edit-link secret
 * map for tests. An event from the last hour shows {@link RecreateHint}
 * above the form. A submit with the same title asks before it creates.
 *
 * @example <CreateEventForm />
 */
export function CreateEventForm({
  edit,
  search,
  seed = null,
  now,
  recentEvents,
  recentTimeZone,
  recentOrganizerKeys,
}: {
  edit?: EventEditForm;
  search?: string;
  seed?: CreateFormSeed | null;
  /** Clock for the use-case chips and the hour-old recreate notice. The page omits it. Tests pass a fixed instant. */
  now?: Date;
  /** Saved events for tests. Omit to read this device. */
  recentEvents?: readonly CreatedEventRecord[];
  /** Zone for the recent-event day label. Omit to use the device zone. */
  recentTimeZone?: string;
  /** Edit-link secrets for tests. Omit to read this device. */
  recentOrganizerKeys?: Readonly<Record<string, string>>;
} = {}) {
  // The edit form is already seeded. Search params would suspend the page.
  if (edit) {
    return (
      <CreateEventFormBody
        edit={edit}
        search=""
        now={now}
        recentEvents={recentEvents}
        recentTimeZone={recentTimeZone}
        recentOrganizerKeys={recentOrganizerKeys}
      />
    );
  }
  if (search !== undefined) {
    // A chip sets `template`. Remount so the blank range does not stick over the prefill.
    const templateKey = parseCreatePrefill(search).template ?? "";
    return (
      <CreateEventFormBody
        key={templateKey}
        search={search}
        seed={seed}
        now={now}
        recentEvents={recentEvents}
        recentTimeZone={recentTimeZone}
        recentOrganizerKeys={recentOrganizerKeys}
      />
    );
  }
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-2xl px-4 py-10 text-sm text-slate-500 dark:text-slate-400">…</div>
      }
    >
      <CreateEventFormFromQuery />
    </Suspense>
  );
}

function CreateEventFormFromQuery() {
  const { locale } = useI18n();
  const searchParams = useSearchParams();
  const search = searchParams.toString();
  const from = parseCreatePrefill(search).from;
  // No source event. The participant banner can still greet a blank form.
  if (!from) return <CreateEventForm search={search} />;
  // A new id or language remounts the fetch so the previous title cannot stick.
  return <CreateEventFormFromEvent key={`${from}:${locale}`} search={search} eventId={from} />;
}

/**
 * Copy one public event into the create form.
 *
 * Mounted only when `?from=` is a public id. A failed or unusable response
 * opens the same blank form as a normal visit.
 *
 * @param search - Raw query, without a leading `?`.
 * @param eventId - Sanitized id from {@link parseCreatePrefill}.
 */
function CreateEventFormFromEvent({ search, eventId }: { search: string; eventId: string }) {
  const { locale } = useI18n();
  const [seed, setSeed] = useState<CreateFormSeed | null | undefined>(undefined);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();

    async function load() {
      try {
        const response = await fetch(`/api/events/${encodeURIComponent(eventId)}`, {
          signal: controller.signal,
        });
        if (!active) return;
        if (!response.ok) {
          setSeed(null);
          return;
        }
        const body: unknown = await response.json();
        if (!active) return;
        setSeed(createSeedFromPublicEvent(body, locale));
      } catch (error) {
        if (!active) return;
        // A replaced id aborts the previous fetch. That is not a blank form.
        if (error instanceof Error && error.name === "AbortError") return;
        setSeed(null);
      }
    }

    void load();
    return () => {
      active = false;
      controller.abort();
    };
  }, [eventId, locale]);

  if (seed === undefined) {
    return <div className="mx-auto max-w-2xl px-4 py-10 text-sm text-slate-500 dark:text-slate-400">…</div>;
  }
  return <CreateEventForm key={seed ? `${eventId}:${locale}` : `blank:${eventId}`} search={search} seed={seed} />;
}

function CreateEventFormBody({
  edit,
  search,
  seed = null,
  now,
  recentEvents,
  recentTimeZone,
  recentOrganizerKeys,
}: {
  edit?: EventEditForm;
  search: string;
  seed?: CreateFormSeed | null;
  now?: Date;
  recentEvents?: readonly CreatedEventRecord[];
  recentTimeZone?: string;
  recentOrganizerKeys?: Readonly<Record<string, string>>;
}) {
  const { t, locale, format: fmt } = useI18n();
  const router = useRouter();
  const prefill = useMemo(() => parseCreatePrefill(search), [search]);
  // Participant utm only. organizer_copy is the host, so that visit stays quiet.
  const participantWelcome = !edit && isParticipantCreateWelcome(search);
  // Days before today are not part of the next round. Title and hours stay.
  const copiedSeed = useMemo(() => {
    if (!seed) return null;
    return seedKeepingUpcomingDays(
      seed,
      calendarDateInTimeZone(seed.organizerTimezone, now ?? new Date()),
    );
  }, [now, seed]);
  const titleInputRef = useRef<HTMLInputElement>(null);
  const didFocusTitle = useRef(false);
  const submitAnchorRef = useRef<HTMLDivElement>(null);
  const datesSectionRef = useRef<HTMLDivElement>(null);
  const candidateHintRef = useRef<HTMLParagraphElement>(null);
  // False until the in-flow button leaves the viewport. The bar then keeps Create on screen.
  const [submitOffscreen, setSubmitOffscreen] = useState(false);
  // True while the day chips or calendar sit in the bar's strip, so the bar does not cover them.
  const [datesUnderBar, setDatesUnderBar] = useState(false);
  // True while the title hint sits in the bar's strip, so the first phone screen can read it.
  const [hintUnderBar, setHintUnderBar] = useState(false);
  // Bumped on every dates_required reject so a second submit scrolls again.
  const [datesErrorNonce, setDatesErrorNonce] = useState(0);

  useEffect(() => {
    if (!participantWelcome || didFocusTitle.current) return;
    didFocusTitle.current = true;
    // One focus so the title is ready to type. Later keystrokes keep the cursor.
    titleInputRef.current?.focus();
  }, [participantWelcome]);

  useEffect(() => {
    const node = submitAnchorRef.current;
    if (!node || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry) return;
        setSubmitOffscreen(!entry.isIntersecting);
      },
      { threshold: 0.6 },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  // Server snapshot is UTC. After hydration the client snapshot is the browser zone.
  const detectedZone = useSyncExternalStore(
    subscribeBrowserTimezone,
    detectTimezone,
    serverTimezoneSnapshot,
  );
  const suggestedZone = initialOrganizerTimezone(detectedZone, prefill.timezone);
  const revealFromLink = shouldRevealTimezone({
    organizerZone: suggestedZone,
    detectedZone,
    prefillTimezone: prefill.timezone,
    withTimezone: prefill.withTimezone,
  });

  const [timezoneOverride, setTimezoneOverride] = useState<string | null>(
    edit?.organizerTimezone ?? copiedSeed?.organizerTimezone ?? null,
  );
  const timezone = timezoneOverride ?? suggestedZone;
  // `?template=` fills title, days, and hours. A normal /create visit leaves this null.
  const template = useMemo(
    () =>
      prefill.template
        ? resolveOccasionTemplate(prefill.template, locale, new Date(), timezone)
        : null,
    [prefill.template, locale, timezone],
  );
  const [titleOverride, setTitleOverride] = useState<string | null>(
    edit ? edit.title : (copiedSeed?.title ?? null),
  );
  // An explicit `?title=` from a time-difference link wins over the template.
  // A copied event sets the override, so that suggestion wins over both.
  const title = titleOverride ?? prefill.title ?? template?.formTitle ?? "";
  // Untouched dates follow the zone that will be saved, including the post-hydration browser zone.
  const suggestedRange = useMemo(() => getDefaultDateRange(timezone), [timezone]);
  // 09:00 has started, so the untouched range and the attendance block begin tomorrow.
  const rangeAnchor = useMemo(
    () => defaultCreateDate(timezone, new Date(), 9 * 60),
    [timezone],
  );
  // The Change control opens the picker; city-pair links open it on their own.
  const [timezoneForcedOpen, setTimezoneForcedOpen] = useState(false);
  const timezoneOpen = revealFromLink || timezoneForcedOpen;
  const [intent, setIntent] = useState<"schedule" | "fixed">(
    (edit?.dateMode ?? copiedSeed?.dateMode) === "fixed" ? "fixed" : "schedule",
  );
  // Default on, including events saved before the switch existed.
  const [allowMaybe, setAllowMaybe] = useState(
    () => (edit ? edit.allowMaybe : copiedSeed?.allowMaybe !== false),
  );
  const [maybeConfirmOpen, setMaybeConfirmOpen] = useState(false);
  const [hideConfirm, setHideConfirm] = useState<{
    people: number;
    slots: number;
    body: Record<string, unknown>;
  } | null>(null);
  const [recreateConfirm, setRecreateConfirm] = useState<{
    event: CreatedEventRecord;
    organizerKey: string | null;
    body: Record<string, unknown>;
  } | null>(null);
  // Set before paint so a second submit cannot open the dialog twice.
  const recreateConfirmRef = useRef(false);
  const maybeTurnOffRef = useRef<HTMLButtonElement>(null);
  // State alone misses a second click before the button paints disabled.
  const inFlightRef = useRef(false);
  // One key for this mount, including a retry after an error.
  const idempotencyKeyRef = useRef<string | null>(null);
  // After a successful create, persist must not write the finished form back.
  const draftPersistOffRef = useRef(false);
  const [fixedOverride, setFixedOverride] = useState<
    { date: string; startMinutes: number; endMinutes: number }[] | null
  >(
    edit?.dateMode === "fixed"
      ? edit.fixedBlocks
      // A copy whose attendance days already ended uses the form's own block.
      : copiedSeed?.dateMode === "fixed" && copiedSeed.fixedBlocks.length > 0
        ? copiedSeed.fixedBlocks
        : null,
  );
  const defaultFixedBlocks = useMemo(
    () => [{ date: rangeAnchor, startMinutes: 9 * 60, endMinutes: 11 * 60 }],
    [rangeAnchor],
  );
  const fixedBlocks = fixedOverride ?? defaultFixedBlocks;
  const [dateModeOverride, setDateModeOverride] = useState<DateMode | null>(
    edit && edit.dateMode !== "fixed"
      ? edit.dateMode
      : copiedSeed && copiedSeed.dateMode !== "fixed"
        ? copiedSeed.dateMode
        : null,
  );
  const dateMode = dateModeOverride ?? template?.dateMode ?? "range";
  const [rangeStartOverride, setRangeStartOverride] = useState<string | null>(
    edit?.rangeStart ?? copiedSeed?.rangeStart ?? null,
  );
  const [rangeEndOverride, setRangeEndOverride] = useState<string | null>(
    edit?.rangeEnd ?? copiedSeed?.rangeEnd ?? null,
  );
  const rangeStart = rangeStartOverride ?? rangeAnchor;
  const rangeEnd = rangeEndOverride ?? addCalendarDays(rangeAnchor, 6);
  const [excludedDays, setExcludedDays] = useState<string[]>(
    () => edit?.excludedDays ?? copiedSeed?.excludedDays ?? [],
  );
  const [specificDaysOverride, setSpecificDaysOverride] = useState<string[] | null>(
    edit ? edit.specificDays : copiedSeed ? copiedSeed.specificDays : null,
  );
  const specificDays = useMemo(
    () => specificDaysOverride ?? template?.specificDays ?? [],
    [specificDaysOverride, template],
  );
  const [specificDatetimes, setSpecificDatetimes] = useState<string[]>(
    edit?.specificDatetimes ?? copiedSeed?.specificDatetimes ?? [],
  );
  const [newDateOverride, setNewDateOverride] = useState<string | null>(null);
  // Edit starts the add-candidate fields on the day after the last candidate.
  const composerDefault = edit
    ? nextComposerDefault(edit, rangeAnchor)
    : { date: rangeAnchor, minutes: 10 * 60 };
  const newDate = newDateOverride ?? composerDefault.date;
  const [newTimeMinutes, setNewTimeMinutes] = useState(composerDefault.minutes);
  const [slotDurationOverride, setSlotDurationOverride] = useState<number | null>(
    edit?.slotDurationMinutes ?? copiedSeed?.slotDurationMinutes ?? null,
  );
  const slotDuration = slotDurationOverride ?? template?.slotDurationMinutes ?? 60;
  const [timeStartOverride, setTimeStartOverride] = useState<number | null>(
    edit?.timeStartMinutes ?? copiedSeed?.timeStartMinutes ?? null,
  );
  const [timeEndOverride, setTimeEndOverride] = useState<number | null>(
    edit?.timeEndMinutes ?? copiedSeed?.timeEndMinutes ?? null,
  );
  const timeStartMinutes = timeStartOverride ?? template?.timeStartMinutes ?? 9 * 60;
  // An untouched end is one slot after the start. Templates keep their own end.
  const timeEndMinutes =
    timeEndOverride ??
    template?.timeEndMinutes ??
    defaultTimeEndMinutes(timeStartMinutes, slotDuration);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  // False until the mount effect has decided whether a draft should fill the form.
  const [draftReady, setDraftReady] = useState(false);
  const [draftRestored, setDraftRestored] = useState(false);

  const candidateDays = useMemo(() => {
    if (dateMode !== "specific") return [];
    const today = getDefaultDateRange(timezone).start;
    const windowDays = specificDayChoices(timezone, rangeStart, 14);
    // Template days, a saved edit, and a copied event can sit outside the usual 14-day window.
    const pinned = copiedSeed?.specificDays.length
      ? copiedSeed.specificDays
      : (template?.specificDays ?? edit?.specificDays ?? []);
    // Edit must keep offering the upcoming window. A pinned-only list cannot add a day.
    if (edit) return editSpecificDayChoices(windowDays, pinned, specificDays, today);
    if (pinned.length > 0) {
      const upcoming = pinned.filter((day) => day >= today || specificDays.includes(day));
      const extra = specificDays.filter((day) => !pinned.includes(day));
      if (upcoming.length > 0 || extra.length > 0) return [...new Set([...upcoming, ...extra])].sort();
    }
    return windowDays;
  }, [copiedSeed, dateMode, edit, rangeStart, specificDays, template, timezone]);

  const startOptions = listHalfHourMinutes(false);
  const endOptions = listHalfHourMinutes(true).filter((minutes) => minutes > 0);

  const specificDayBase = () =>
    specificDaysOverride ?? template?.specificDays ?? edit?.specificDays ?? copiedSeed?.specificDays ?? [];

  const toggleSpecificDay = (day: string) => {
    trackCreate("create_date_pick");
    setSpecificDaysOverride((prev) => {
      const base = prev ?? template?.specificDays ?? edit?.specificDays ?? copiedSeed?.specificDays ?? [];
      return base.includes(day) ? base.filter((item) => item !== day) : [...base, day].sort();
    });
  };

  const addSpecificDay = (day: string) => {
    if (!day || specificDayBase().includes(day)) return;
    trackCreate("create_date_pick");
    setSpecificDaysOverride([...specificDayBase(), day].sort());
  };

  const addDatetime = () => {
    if (!newDate) return;
    trackCreate("create_date_pick");
    const hour = Math.floor(newTimeMinutes / 60);
    const minute = newTimeMinutes % 60;
    const key = `${newDate}T${hour.toString().padStart(2, "0")}:${minute.toString().padStart(2, "0")}`;
    setSpecificDatetimes((prev) =>
      prev.includes(key) ? prev : [...prev, key].sort(),
    );
  };

  const answersPresent = (edit?.answerCount ?? 0) > 0;
  // 出欠 with answers stays title-only. A schedule poll can still move dates and hours.
  const fixedLocked = Boolean(edit) && answersPresent && intent === "fixed";
  const showSlotEditor = Boolean(edit) && answersPresent && intent === "schedule";

  useEffect(() => {
    if (!maybeConfirmOpen) return;
    maybeTurnOffRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMaybeConfirmOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [maybeConfirmOpen]);

  useEffect(() => {
    // The title sits above the dates. Bring it back when Create fails for a missing name.
    if (error !== t.create.errors.titleRequired) return;
    titleInputRef.current?.focus();
  }, [error, t.create.errors.titleRequired]);

  useLayoutEffect(() => {
    const node = datesSectionRef.current;
    if (!node) return;
    const measure = () => {
      const rect = node.getBoundingClientRect();
      setDatesUnderBar(datesCoveredByStickyBar(rect, window.innerHeight));
    };
    measure();
    window.addEventListener("scroll", measure, true);
    window.addEventListener("resize", measure);
    return () => {
      window.removeEventListener("scroll", measure, true);
      window.removeEventListener("resize", measure);
    };
  }, [dateMode, error, excludedDays, fixedBlocks, intent, rangeEnd, rangeStart, specificDatetimes, specificDays]);

  useEffect(() => {
    if (datesErrorNonce === 0) return;
    const section = datesSectionRef.current;
    // Center the calendar so the fixed bar, when it is showing, does not cover the alert.
    section?.scrollIntoView({ block: "center" });
    const target =
      intent === "fixed"
        ? document.getElementById("fixed-date-0")
        : dateMode === "datetimes"
          ? document.getElementById("newDate")
          : dateMode === "range"
            ? document.getElementById("rangeStart")
            : section?.querySelector("button");
    if (target instanceof HTMLElement) {
      target.focus({ preventScroll: true });
      return;
    }
    section?.setAttribute("tabindex", "-1");
    section?.focus({ preventScroll: true });
  }, [dateMode, datesErrorNonce, intent]);

  const requestAllowMaybe = (next: boolean) => {
    // Turning たぶん back on does not need a warning.
    if (next || !edit?.hasMaybeAnswer) {
      setAllowMaybe(next);
      setMaybeConfirmOpen(false);
      return;
    }
    setMaybeConfirmOpen(true);
  };

  const maybeField = intent === "schedule" ? { allowMaybe } : {};

  const ensureIdempotencyKey = () => {
    if (!idempotencyKeyRef.current) {
      idempotencyKeyRef.current = crypto.randomUUID();
    }
    return idempotencyKeyRef.current;
  };

  const trackCreate = (
    type: "create_title_input" | "create_date_pick" | "create_time_change" | "create_submit_invalid",
    metadata?: Record<string, unknown>,
  ) => {
    // Edits are a different job. Mixing them would hide where new events drop.
    if (edit) return;
    trackCreateStepOnce(type, metadata);
  };

  const rejectCreate = (code: string) => {
    setError(createErrorText(code, t.create.errors));
    // Rate limits and unknown codes still show text. They are not a form step.
    if (isCreateValidationReason(code)) trackCreate("create_submit_invalid", { reason: code });
    // The alert mounts on the next paint. The nonce effect scrolls to it.
    if (code === "dates_required") setDatesErrorNonce((nonce) => nonce + 1);
  };

  const saveEvent = async (body: Record<string, unknown>): Promise<boolean> => {
    // The edit form ignores the URL, so read the live query. `?internal=1` has to
    // survive this replace or the created page view is counted. The path prefix
    // is the locale of this submit, including when the layout prop is stale.
    const pagePath = typeof window === "undefined" ? "/" : window.location.pathname;
    const currentSearch = typeof window === "undefined" ? "" : window.location.search;

    if (!edit) {
      const result = await submitCreateEvent(
        inFlightRef,
        prefill.template ? { ...body, template: prefill.template } : body,
        ensureIdempotencyKey(),
        {
          onStart: () => setLoading(true),
          // The API records the create. The cookie alone was missing on that request.
          headers: analyticsRequestHeaders({ "Content-Type": "application/json" }),
        },
      );
      // A second submit while the first is open must not re-enable the button.
      if (result.status === "ignored") return true;
      if (result.status === "failed") {
        rejectCreate(result.error);
        return false;
      }
      // Public history stays free of the secret. The edit link reads the other map.
      rememberCreatedEvent({
        id: result.id,
        title: typeof body.title === "string" ? body.title : "",
      });
      // The event exists. A later /create visit should start blank.
      draftPersistOffRef.current = true;
      clearCreateDraft();
      if (result.organizerKey) rememberOrganizerKey(result.id, result.organizerKey);
      // The API returns an unprefixed path. `/create` stays on `/e/.../created`.
      router.replace(createdRedirectFromPage(result.createdPath, pagePath, currentSearch));
      return true;
    }

    if (inFlightRef.current) return true;
    inFlightRef.current = true;
    setLoading(true);
    try {
      const response = await fetch(`/api/events/${edit.eventId}/edit`, {
        method: "PATCH",
        headers: analyticsRequestHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ key: edit.organizerKey, ...body }),
      });
      const data = (await response.json()) as {
        error?: string;
        confirmedCleared?: boolean;
      };
      if (!response.ok) {
        inFlightRef.current = false;
        rejectCreate(typeof data.error === "string" ? data.error : "");
        return false;
      }
      // confirmed-cleared still counts as a save. The created page shows both lines.
      const notice = data.confirmedCleared ? "confirmed-cleared" : "saved";
      router.replace(
        createdRedirectFromPage(
          `/e/${edit.eventId}/created?key=${encodeURIComponent(edit.organizerKey)}&notice=${notice}`,
          pagePath,
          currentSearch,
        ),
      );
      return true;
    } catch (error) {
      inFlightRef.current = false;
      throw error;
    }
  };

  const commit = async (body: Record<string, unknown>) => {
    try {
      const saved = await saveEvent(body);
      // Failure re-enables. Success stays pending until the next page opens.
      if (!saved) setLoading(false);
    } catch {
      inFlightRef.current = false;
      setLoading(false);
      setError(t.create.errors.generic);
    }
  };

  const organizerKeyFor = (id: string): string | null => {
    if (recentOrganizerKeys) return recentOrganizerKeys[id] ?? null;
    return readOrganizerKey(id);
  };

  const requestCommit = async (body: Record<string, unknown>) => {
    // Editing already keeps the share URL. The confirm is only for a new event.
    if (!edit && !recreateConfirmRef.current) {
      const match = recreateMatchByTitle(
        recentEvents ?? readCreatedEvents(),
        typeof body.title === "string" ? body.title : "",
        now ?? new Date(),
      );
      if (match) {
        recreateConfirmRef.current = true;
        setRecreateConfirm({
          event: match,
          organizerKey: organizerKeyFor(match.id),
          body,
        });
        trackClientEvent("recreate_confirm_view", { eventId: match.id });
        return;
      }
    }
    await commit(body);
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    // Enter and a click can both submit before the disabled paint.
    if (inFlightRef.current) return;
    // The confirm is already open. Enter must not start a second create.
    if (recreateConfirmRef.current) return;
    setError(null);

    if (!title.trim()) {
      rejectCreate("title_required");
      return;
    }

    // 出欠 keeps the blocks. Title and the maybe switch are the writable fields.
    if (edit && fixedLocked) {
      await requestCommit({ title, ...maybeField });
      return;
    }

    if (intent === "fixed") {
      const read = readFixedBlocks(fixedBlocks);
      if (!read.ok) {
        rejectCreate(read.error);
        return;
      }
      const first = read.blocks[0];
      const fixedDraft: EventSlotConfig = {
        organizerTimezone: timezone,
        dateMode: "fixed",
        specificDatetimes: serializeFixedBlocks(read.blocks),
        timeStart: 0,
        timeEnd: 24,
        timeStartMinutes: first?.startMinutes ?? null,
        timeEndMinutes: first?.endMinutes ?? null,
        slotDurationMinutes: first ? first.endMinutes - first.startMinutes : null,
      };
      const fixedFailure = createSlotFailure(fixedDraft, new Date());
      if (fixedFailure) {
        rejectCreate(fixedFailure);
        return;
      }
      await requestCommit({
        title,
        organizerTimezone: timezone,
        dateMode: "fixed",
        fixedBlocks: read.blocks.map((block) => ({
          date: block.date,
          startMinutes: block.startMinutes,
          endMinutes: block.endMinutes,
        })),
      });
      return;
    }

    if (dateMode !== "datetimes" && timeEndMinutes <= timeStartMinutes) {
      rejectCreate("time_invalid");
      return;
    }

    if (dateMode === "specific" && specificDays.length === 0) {
      rejectCreate("dates_required");
      return;
    }

    // The date field counts even when 追加 was not pressed. An empty field does not.
    const submittedDatetimes = datetimesForSubmit(specificDatetimes, newDate, newTimeMinutes);
    if (dateMode === "datetimes" && submittedDatetimes.length === 0) {
      rejectCreate("dates_required");
      return;
    }

    // A start with no end is that one day. No start at all is still dates_required.
    const submittedRange = dateMode === "range" ? normalizeCreateRange(rangeStart, rangeEnd) : null;
    if (dateMode === "range" && !submittedRange) {
      rejectCreate("dates_required");
      return;
    }

    const submittedExcluded =
      submittedRange == null
        ? []
        : daysInsideRange(excludedDays, submittedRange.start, submittedRange.end);
    const draft: EventSlotConfig = {
      organizerTimezone: timezone,
      dateMode,
      rangeStart: submittedRange?.start ?? null,
      rangeEnd: submittedRange?.end ?? null,
      excludedDays: dateMode === "range" && submittedExcluded.length > 0 ? submittedExcluded : null,
      specificDays: dateMode === "specific" ? JSON.stringify(specificDays) : null,
      specificDatetimes:
        dateMode === "datetimes" ? JSON.stringify(submittedDatetimes) : null,
      timeStart: 0,
      timeEnd: 24,
      timeStartMinutes: dateMode === "datetimes" ? null : timeStartMinutes,
      timeEndMinutes: dateMode === "datetimes" ? null : timeEndMinutes,
      slotDurationMinutes: slotDuration,
    };
    // Same rule as POST /api/events, so a short window or a finished day fails here.
    const failure = createSlotFailure(draft, new Date());
    if (failure) {
      rejectCreate(failure);
      return;
    }

    const scheduleBody = {
      title,
      organizerTimezone: timezone,
      dateMode,
      rangeStart: submittedRange?.start,
      rangeEnd: submittedRange?.end,
      ...(dateMode === "range" && submittedExcluded.length > 0
        ? { excludedDays: submittedExcluded }
        : {}),
      specificDays: dateMode === "specific" ? specificDays : undefined,
      specificDatetimes: dateMode === "datetimes" ? submittedDatetimes : undefined,
      timeStartMinutes: dateMode === "datetimes" ? undefined : timeStartMinutes,
      timeEndMinutes: dateMode === "datetimes" ? undefined : timeEndMinutes,
      slotDurationMinutes: slotDuration,
      ...maybeField,
    };

    // Ask only when a visible yes, maybe, or no would leave the grid. The rows stay stored.
    if (edit && answersPresent) {
      const readForHide = readEventDraft(scheduleBody, new Date());
      if (!readForHide.ok) {
        rejectCreate(readForHide.error);
        return;
      }
      const preview = previewEditGrid(edit.current, readForHide.draft);
      if (preview.structural) {
        const impact = hiddenAnswerImpact({
          marks: edit.answerMarks,
          currentKeys: edit.slotKeys,
          nextKeys: preview.slotKeys,
        });
        if (impact.slots > 0) {
          setHideConfirm({ people: impact.people, slots: impact.slots, body: scheduleBody });
          return;
        }
      }
    }

    await requestCommit(scheduleBody);
  };

  const previewModel = useMemo(() => {
    const body =
      intent === "fixed"
        ? {
            title: title.trim() || "preview",
            organizerTimezone: timezone,
            dateMode: "fixed" as const,
            fixedBlocks: fixedBlocks.map((block) => ({
              date: block.date,
              startMinutes: block.startMinutes,
              endMinutes: block.endMinutes,
            })),
          }
        : {
            title: title.trim() || "preview",
            organizerTimezone: timezone,
            dateMode,
            rangeStart:
              dateMode === "range" ? normalizeCreateRange(rangeStart, rangeEnd)?.start : undefined,
            rangeEnd:
              dateMode === "range" ? normalizeCreateRange(rangeStart, rangeEnd)?.end : undefined,
            excludedDays:
              dateMode === "range"
                ? daysInsideRange(excludedDays, rangeStart, rangeEnd)
                : undefined,
            specificDays: dateMode === "specific" ? specificDays : undefined,
            specificDatetimes:
              dateMode === "datetimes"
                ? datetimesForSubmit(specificDatetimes, newDate, newTimeMinutes)
                : undefined,
            timeStartMinutes: dateMode === "datetimes" ? undefined : timeStartMinutes,
            timeEndMinutes: dateMode === "datetimes" ? undefined : timeEndMinutes,
            slotDurationMinutes: slotDuration,
          };
    const read = readEventDraft(body, new Date());
    // An empty day list is the empty preview, not a warning, until they submit.
    if (!read.ok) {
      if (read.error === "dates_required" || read.error === "title_required") {
        return { error: null as string | null, keys: [] as string[] };
      }
      return { error: read.error, keys: [] as string[] };
    }
    // Unchanged settings keep candidates that were added or removed later.
    if (!edit) {
      return { error: null as string | null, keys: read.slotKeys, structural: true };
    }
    const preview = previewEditGrid(edit.current, read.draft);
    return {
      error: null as string | null,
      keys: preview.slotKeys,
      structural: preview.structural,
    };
  }, [
    dateMode,
    edit,
    excludedDays,
    fixedBlocks,
    intent,
    rangeEnd,
    rangeStart,
    newDate,
    newTimeMinutes,
    slotDuration,
    specificDatetimes,
    specificDays,
    timeEndMinutes,
    timeStartMinutes,
    timezone,
    title,
  ]);

  const modes: { id: DateMode; label: string }[] = [
    { id: "range", label: t.create.form.dateModeRange },
    { id: "specific", label: t.create.form.dateModeSpecific },
    { id: "datetimes", label: t.create.form.dateModeDatetimes },
  ];

  const currentDraftFields = (): CreateDraftFields => ({
    title,
    intent,
    dateMode,
    rangeStart,
    rangeEnd,
    excludedDays,
    specificDays,
    specificDatetimes,
    newDate,
    newTimeMinutes,
    timeStartMinutes,
    timeEndMinutes,
    slotDurationMinutes: slotDuration,
    timezone,
    timezoneForcedOpen,
    allowMaybe,
    fixedBlocks: fixedBlocks.map((block) => ({
      date: block.date,
      startMinutes: block.startMinutes,
      endMinutes: block.endMinutes,
    })),
  });

  const blankDraftFields = (): CreateDraftFields => {
    // Match the values this visit opened with, including a template or `?from=` copy.
    const seed = copiedSeed;
    const seedIntent = seed?.dateMode === "fixed" ? "fixed" : "schedule";
    const seedDateMode =
      seed && seed.dateMode !== "fixed" ? seed.dateMode : (template?.dateMode ?? "range");
    const seedSlot = seed?.slotDurationMinutes ?? template?.slotDurationMinutes ?? 60;
    const seedStart = seed?.timeStartMinutes ?? template?.timeStartMinutes ?? 9 * 60;
    const seedEnd =
      seed?.timeEndMinutes ??
      template?.timeEndMinutes ??
      defaultTimeEndMinutes(seedStart, seedSlot);
    return {
      title: seed?.title ?? prefill.title ?? template?.formTitle ?? "",
      intent: seedIntent,
      dateMode: seedDateMode,
      rangeStart: seed?.rangeStart ?? rangeAnchor,
      rangeEnd: seed?.rangeEnd ?? addCalendarDays(rangeAnchor, 6),
      excludedDays: seed?.excludedDays ?? [],
      specificDays: seed ? seed.specificDays : (template?.specificDays ?? []),
      specificDatetimes: seed?.specificDatetimes ?? [],
      newDate: rangeAnchor,
      newTimeMinutes: 10 * 60,
      timeStartMinutes: seedStart,
      timeEndMinutes: seedEnd,
      slotDurationMinutes: seedSlot,
      timezone: seed?.organizerTimezone ?? suggestedZone,
      timezoneForcedOpen: false,
      allowMaybe: seed ? seed.allowMaybe !== false : true,
      fixedBlocks:
        seed?.dateMode === "fixed" && seed.fixedBlocks.length > 0
          ? seed.fixedBlocks
          : defaultFixedBlocks,
    };
  };

  const applyDraftFields = (draft: CreateDraftFields) => {
    setTitleOverride(draft.title);
    setIntent(draft.intent);
    setDateModeOverride(draft.dateMode === "fixed" ? null : draft.dateMode);
    setRangeStartOverride(draft.rangeStart);
    setRangeEndOverride(draft.rangeEnd);
    setExcludedDays(draft.excludedDays);
    setSpecificDaysOverride(draft.specificDays);
    setSpecificDatetimes(draft.specificDatetimes);
    setNewDateOverride(draft.newDate);
    setNewTimeMinutes(draft.newTimeMinutes);
    setTimeStartOverride(draft.timeStartMinutes);
    setTimeEndOverride(draft.timeEndMinutes);
    setSlotDurationOverride(draft.slotDurationMinutes);
    setTimezoneOverride(draft.timezone);
    setTimezoneForcedOpen(draft.timezoneForcedOpen);
    setAllowMaybe(draft.allowMaybe);
    setFixedOverride(draft.fixedBlocks);
  };

  const resetDraftForm = () => {
    setTitleOverride(null);
    setIntent("schedule");
    setDateModeOverride(null);
    setRangeStartOverride(null);
    setRangeEndOverride(null);
    setExcludedDays([]);
    setSpecificDaysOverride(null);
    setSpecificDatetimes([]);
    setNewDateOverride(null);
    setNewTimeMinutes(10 * 60);
    setTimeStartOverride(null);
    setTimeEndOverride(null);
    setSlotDurationOverride(null);
    setTimezoneOverride(copiedSeed?.organizerTimezone ?? null);
    setTimezoneForcedOpen(false);
    setAllowMaybe(copiedSeed?.allowMaybe !== false);
    setFixedOverride(
      copiedSeed?.dateMode === "fixed" && copiedSeed.fixedBlocks.length > 0
        ? copiedSeed.fixedBlocks
        : null,
    );
    setError(null);
    setDraftRestored(false);
  };

  useLayoutEffect(() => {
    // The edit form is a saved event, not an unfinished create.
    if (edit) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- edit skips storage; mark ready after mount
      setDraftReady(true);
      return;
    }
    // URL values from parseCreatePrefill win. A copied `?from=` seed is the same visit.
    if (!hasExplicitCreatePrefill(prefill) && !copiedSeed) {
      const draft = readCreateDraft();
      if (draft) {
        applyDraftFields(draft);
        setDraftRestored(true);
        const path = typeof window === "undefined" ? "/create" : window.location.pathname;
        if (!createDraftRestoreSeen.has(path)) {
          createDraftRestoreSeen.add(path);
          trackClientEvent("create_draft_restored");
        }
      }
    }
    setDraftReady(true);
    // Restore once on mount. Later field edits are the persist effect.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- mount-only restore
  }, []);

  useEffect(() => {
    if (edit || !draftReady || draftPersistOffRef.current) return;
    const fields = currentDraftFields();
    const blank = blankDraftFields();
    // An untouched template or `?from=` visit must not wipe a draft from a plain /create visit.
    if ((hasExplicitCreatePrefill(prefill) || copiedSeed) && !createDraftIsMeaningful(fields, blank)) {
      return;
    }
    writeCreateDraft(fields, blank);
    // Persist the fields the visitor can change. draftReady waits for restore.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- field list is the form
  }, [
    allowMaybe,
    dateMode,
    draftReady,
    edit,
    excludedDays,
    fixedBlocks,
    intent,
    newDate,
    newTimeMinutes,
    rangeEnd,
    rangeStart,
    slotDuration,
    specificDatetimes,
    specificDays,
    timeEndMinutes,
    timeStartMinutes,
    timezone,
    timezoneForcedOpen,
    title,
  ]);

  const createGuide = intent === "fixed" ? t.guide.createFixed : t.guide.create;
  // "Dates are already filled in" is wrong when the organizer cleared every day.
  const guideSteps: [string, string, string] =
    intent === "schedule" && dateMode === "specific" && specificDays.length === 0
      ? [t.guide.create.emptyDays, createGuide.steps[1], createGuide.steps[2]]
      : createGuide.steps;
  const titleMissing = error === t.create.errors.titleRequired;
  const datesMissing = error === t.create.errors.datesRequired;
  // Edit, attendance, and an empty day list would make "already filled" a lie.
  const candidateHintSpan =
    edit || intent === "fixed"
      ? null
      : createCandidateDaySpan(
          filledCreateCandidateDays({
            intent,
            dateMode,
            rangeStart,
            rangeEnd,
            excludedDays,
            specificDays,
            specificDatetimes,
            newDate,
            newTimeMinutes,
          }),
        );
  const candidateHint = candidateHintSpan
    ? fmt(t.create.form.candidateReadyHint, {
        period: formatCreateCandidatePeriod(
          candidateHintSpan.start,
          candidateHintSpan.end,
          locale,
        ),
      })
    : null;
  useLayoutEffect(() => {
    const measure = () => {
      const hint = candidateHintRef.current;
      // The reserved 132px strip is taller than the bar. The hint uses the real bar so 390 still shows Create.
      setHintUnderBar(
        hint
          ? datesCoveredByStickyBar(hint.getBoundingClientRect(), window.innerHeight, error ? 100 : 72)
          : false,
      );
    };
    measure();
    window.addEventListener("scroll", measure, true);
    window.addEventListener("resize", measure);
    return () => {
      window.removeEventListener("scroll", measure, true);
      window.removeEventListener("resize", measure);
    };
  }, [candidateHint, error]);
  const titleDescribedBy = [
    titleMissing ? "create-title-error" : null,
    candidateHint ? "create-candidate-ready" : null,
  ]
    .filter((id): id is string => id != null)
    .join(" ");
  const datesDescribedBy = datesMissing ? "create-dates-error" : undefined;
  const datesError = datesMissing ? (
    <p
      id="create-dates-error"
      role="alert"
      className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-300"
    >
      {t.create.errors.datesRequired}
    </p>
  ) : null;
  const submitLabel = loading
    ? edit
      ? t.create.edit.saving
      : t.create.form.submitting
    : edit
      ? fixedLocked
        ? t.create.edit.saveTitle
        : t.create.edit.save
      : t.create.form.submit;

  return (
    <>
    {edit ? null : (
      <RecreateHint
        records={recentEvents}
        now={now}
        organizerKeys={recentOrganizerKeys}
      />
    )}
    {recreateConfirm ? (
      <RecreateConfirmDialog
        title={recreateConfirm.event.title}
        onEdit={() => {
          const pending = recreateConfirm;
          const href = recreateEditHref(locale, pending.event.id, pending.organizerKey);
          // A bad id cannot open edit. Leave the form usable.
          if (!href) {
            recreateConfirmRef.current = false;
            setRecreateConfirm(null);
            return;
          }
          trackClientEvent("recreate_confirm_edit", { eventId: pending.event.id });
          const search = typeof window === "undefined" ? "" : window.location.search;
          router.push(carryInternalFlag(href, new URLSearchParams(search.replace(/^\?/, ""))));
        }}
        onCreateNew={() => {
          const pending = recreateConfirm;
          recreateConfirmRef.current = false;
          setRecreateConfirm(null);
          trackClientEvent("recreate_confirm_new", { eventId: pending.event.id });
          void commit(pending.body);
        }}
      />
    ) : null}
    {edit ? null : (
      <CreateRecentCopy
        search={search}
        events={recentEvents}
        timeZone={recentTimeZone}
        excludeId={
          recentEvents
            ? (recreateHintEvent(recentEvents, now ?? new Date(), null)?.id ?? null)
            : undefined
        }
      />
    )}
    {edit ? null : <PageGuide title={createGuide.title} steps={guideSteps} />}
    {draftRestored ? (
      <section
        data-create-draft-restored=""
        aria-labelledby="create-draft-restored-text"
        className="mb-4 rounded-2xl border border-slate-200 bg-white px-3 py-2.5 sm:px-4 sm:py-3 dark:border-slate-800 dark:bg-slate-950"
      >
        <p
          id="create-draft-restored-text"
          className="text-sm leading-6 text-slate-600 dark:text-slate-300"
        >
          {t.create.draftRestored}
        </p>
        <button
          type="button"
          data-create-draft-start-over=""
          onClick={() => {
            clearCreateDraft();
            resetDraftForm();
          }}
          className="mt-1 text-sm font-medium text-slate-500 underline-offset-2 hover:underline dark:text-slate-400"
        >
          {t.create.draftStartOver}
        </button>
      </section>
    ) : null}
    <Card>
      <CardHeader>
        <CardTitle>{edit ? t.create.edit.title : t.create.title}</CardTitle>
      </CardHeader>
      <CardContent>
        <form
          id="create-event-form"
          noValidate
          onSubmit={handleSubmit}
          className={`flex flex-col gap-6 ${
            (edit && !datesUnderBar) ||
            (!edit && submitOffscreen && !datesUnderBar && !hintUnderBar)
              ? "pb-32 sm:pb-0"
              : ""
          }`}
        >
          {!edit && !copiedSeed && !prefill.template ? (
            <TemplateQuickStart
              chips={templateQuickStart(locale, now ?? new Date())}
              placement="template_chip_create"
              locale={locale}
              title={t.create.quickStart}
              hint={intent === "fixed" ? t.create.quickStartHintFixed : t.create.quickStartHint}
              search={search}
              align="start"
            />
          ) : null}
          {participantWelcome ? (
            <p
              data-participant-create-welcome=""
              className="rounded-xl border border-emerald-200 bg-emerald-50/80 px-4 py-3 text-sm font-medium leading-6 text-emerald-950 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-50"
            >
              {/* A failed or missing from= keeps the original greeting. */}
              {copiedSeed ? t.growth.participantWelcomeCopied : t.growth.participantWelcome}
            </p>
          ) : null}
          {edit && answersPresent ? (
            <p
              data-edit-answers-note=""
              className="text-sm leading-6 text-slate-600 dark:text-slate-300"
            >
              {fixedLocked ? t.create.edit.lockedFixed : t.create.edit.locked}
            </p>
          ) : null}
          {edit && previewModel.structural && !fixedLocked ? (
            <p className="text-sm leading-6 text-slate-600 dark:text-slate-300">
              {t.create.edit.resetHint}
            </p>
          ) : null}
          <fieldset
            disabled={answersPresent}
            className="m-0 min-w-0 space-y-6 border-0 p-0 disabled:opacity-60"
          >
          <div className="grid grid-cols-1 items-stretch gap-2 sm:grid-cols-2">
            {(
              [
                ["schedule", t.create.form.intentSchedule, t.create.form.intentScheduleHint],
                ["fixed", t.create.form.intentFixed, t.create.form.intentFixedHint],
              ] as const
            ).map(([id, label, hint]) => (
              <button
                key={id}
                type="button"
                aria-pressed={intent === id}
                onClick={() => setIntent(id)}
                className={`flex h-full min-h-12 flex-col rounded-xl border px-3 py-2 text-left shadow-sm transition-colors ${
                  intent === id
                    ? "border-emerald-600 bg-emerald-50 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-100"
                    : "border-slate-300 bg-white hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-950 dark:hover:bg-slate-900"
                }`}
              >
                <span className="block text-sm font-semibold leading-snug">{label}</span>
                <span className="mt-1 block text-xs leading-5 text-slate-500 dark:text-slate-400">
                  {hint}
                </span>
              </button>
            ))}
          </div>
          </fieldset>
          <div className={candidateHint ? "-mt-2 space-y-1.5" : "space-y-2 pt-2"}>
            <Label htmlFor="title">{t.create.form.titleLabel}</Label>
            <Input
              ref={titleInputRef}
              id="title"
              value={title}
              onChange={(e) => {
                const next = e.target.value;
                setTitleOverride(next);
                // A prefilled title is not typing. The first real character is.
                if (next.trim()) trackCreate("create_title_input");
              }}
              placeholder={t.create.form.titlePlaceholder}
              aria-invalid={titleMissing || undefined}
              aria-describedby={titleDescribedBy || undefined}
              className={titleMissing ? "scroll-mt-24 border-red-400 ring-2 ring-red-200" : "scroll-mt-24"}
            />
            {candidateHint ? (
              <p
                ref={candidateHintRef}
                id="create-candidate-ready"
                data-create-candidate-ready=""
                className="text-sm leading-5 text-slate-700 dark:text-slate-200"
              >
                {candidateHint}
              </p>
            ) : null}
            {titleMissing ? (
              <p id="create-title-error" className="text-sm text-red-700 dark:text-red-300">
                {t.create.errors.titleRequired}
              </p>
            ) : null}
            {template ? (
              <p className="text-sm leading-6 text-slate-500 dark:text-slate-400">
                {t.create.templateHint}
              </p>
            ) : null}
          </div>

          <>
          <fieldset
            disabled={fixedLocked}
            className="m-0 min-w-0 space-y-6 border-0 p-0 disabled:opacity-60"
          >
          <fieldset
            disabled={answersPresent}
            className="m-0 min-w-0 space-y-2 border-0 p-0 disabled:opacity-60"
          >
            {timezoneOpen ? (
              <>
                <div className="flex items-center justify-between gap-3">
                  <Label htmlFor="timezone">{t.create.form.timezoneLabel}</Label>
                  {/* City-pair links keep the picker visible; a manual open can close. */}
                  {!revealFromLink ? (
                    <button
                      type="button"
                      onClick={() => setTimezoneForcedOpen(false)}
                      className="text-sm font-medium text-slate-500 dark:text-slate-400 underline-offset-2 hover:underline"
                    >
                      {t.create.form.timezoneClose}
                    </button>
                  ) : null}
                </div>
                <TimezoneSelect
                  id="timezone"
                  value={timezone}
                  extra={[timezone, prefill.withTimezone]}
                  onChange={setTimezoneOverride}
                />
                <p className="text-sm leading-6 text-slate-500 dark:text-slate-400">
                  {t.create.form.timezoneHint}
                </p>
                {prefill.timezone ? (
                  <p className="text-sm leading-6 text-emerald-800 dark:text-emerald-200">
                    {prefill.withTimezone
                      ? fmt(t.create.prefillWith, {
                          zone: labelForZone(prefill.timezone, locale),
                          guest: labelForZone(prefill.withTimezone, locale),
                        })
                      : fmt(t.create.prefill, {
                          zone: labelForZone(prefill.timezone, locale),
                        })}
                  </p>
                ) : null}
              </>
            ) : (
              <div className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 px-4 py-3 text-sm text-slate-600 dark:bg-slate-900 dark:text-slate-300">
                <p className="min-w-0 flex-1">
                  {fmt(t.create.form.timezoneSummary, {
                    zone: labelForZone(timezone, locale),
                  })}
                </p>
                <button
                  type="button"
                  onClick={() => setTimezoneForcedOpen(true)}
                  className="shrink-0 font-medium text-emerald-700 underline-offset-2 hover:underline dark:text-emerald-300"
                  aria-expanded={false}
                >
                  {t.create.form.timezoneChange}
                </button>
              </div>
            )}
          </fieldset>

          {intent === "schedule" ? (
          <>
          <div className="space-y-3">
            <Label>{t.create.form.dateModeLabel}</Label>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              {modes.map((mode) => (
                <button
                  key={mode.id}
                  type="button"
                  aria-pressed={dateMode === mode.id}
                  onClick={() => setDateModeOverride(mode.id)}
                  className={`flex min-h-12 items-center justify-center rounded-xl border px-3 py-2 text-center text-sm font-medium leading-snug transition-colors ${
                    dateMode === mode.id
                      ? "border-emerald-600 bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200"
                      : "border-slate-200 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-900"
                  }`}
                >
                  {mode.label}
                </button>
              ))}
            </div>
            {/* Blank range create already says the dates are filled, under the title. */}
            {dateMode === "range" && !edit && candidateHint ? null : (
              <p data-create-date-hint="" className="text-sm leading-6 text-slate-600 dark:text-slate-300">
                {dateMode === "range"
                  ? edit
                    ? fmt(t.create.form.dateModeRangeNoteEdit, {
                        start: formatLocalizedDate(rangeStart, locale),
                        end: formatLocalizedDate(rangeEnd, locale),
                      })
                    : t.create.form.dateModeRangeNote
                  : dateMode === "specific"
                    ? t.create.form.dateModeSpecificNote
                    : t.create.form.dateModeDatetimesNote}
              </p>
            )}
          </div>

          <div
            ref={datesSectionRef}
            data-create-dates=""
            data-create-range-start={dateMode === "range" ? rangeStart : undefined}
            data-create-range-end={dateMode === "range" ? rangeEnd : undefined}
            className="scroll-mt-24 scroll-mb-40 space-y-3"
          >
          {dateMode === "range" ? (
            <DateRangeField
              startId="rangeStart"
              endId="rangeEnd"
              startLabel={t.create.form.rangeStart}
              endLabel={t.create.form.rangeEnd}
              start={rangeStart}
              end={rangeEnd}
              today={suggestedRange.start}
              invalid={datesMissing}
              describedBy={datesDescribedBy}
              onChange={(nextStart, nextEnd) => {
                setRangeStartOverride(nextStart);
                setRangeEndOverride(nextEnd);
                setExcludedDays((current) => daysInsideRange(current, nextStart, nextEnd));
                trackCreate("create_date_pick");
              }}
            />
          ) : null}

          {dateMode === "range" ? (
            <RangeDayExcludes
              start={rangeStart}
              end={rangeEnd}
              excluded={excludedDays}
              locale={locale}
              labels={{
                group: t.create.form.rangeExcludeGroup,
                hint: t.create.form.rangeExcludeHint,
                count: t.create.form.rangeExcludeCount,
                exclude: t.create.form.rangeExclude,
                restore: t.create.form.rangeRestore,
              }}
              onToggle={(day) => {
                setExcludedDays((current) => {
                  const inside = daysInsideRange(current, rangeStart, rangeEnd);
                  return inside.includes(day)
                    ? inside.filter((item) => item !== day)
                    : [...inside, day];
                });
                trackCreate("create_date_pick");
              }}
            />
          ) : null}

          {dateMode === "specific" ? (
            <div className="space-y-2">
              <Label>{t.create.form.specificDays}</Label>
              <div
                role="group"
                aria-label={t.create.form.specificDays}
                aria-describedby={datesDescribedBy}
                className={`grid grid-cols-2 gap-2 sm:grid-cols-3 ${
                  datesMissing ? "rounded-xl ring-2 ring-red-200" : ""
                }`}
              >
                {candidateDays.map((value) => {
                  const selected = specificDays.includes(value);
                  return (
                    <button
                      key={value}
                      type="button"
                      data-day={value}
                      onClick={() => toggleSpecificDay(value)}
                      className={`rounded-xl border px-3 py-2 text-sm transition-colors ${
                        selected
                          ? "border-emerald-600 bg-emerald-600 text-white"
                          : "border-slate-200 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-900"
                      }`}
                    >
                      {formatLocalizedDate(value, locale)}
                    </button>
                  );
                })}
              </div>
              {edit ? (
                <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
                  <div className="space-y-2">
                    <Label htmlFor="add-specific-day">{t.create.form.datetimeDate}</Label>
                  <DateField
                    id="add-specific-day"
                    value={newDate}
                    today={suggestedRange.start}
                    onChange={(iso) => {
                      setNewDateOverride(iso);
                      trackCreate("create_date_pick");
                    }}
                  />
                  </div>
                  <Button
                    type="button"
                    variant="secondary"
                    className="w-full sm:w-auto"
                    onClick={() => addSpecificDay(newDate)}
                  >
                    {t.create.form.addDatetime}
                  </Button>
                </div>
              ) : null}
            </div>
          ) : null}

          {dateMode === "datetimes" ? (
            <div className="space-y-3">
              <Label>
                {fmt(t.create.form.datetimesLabel, {
                  zone: labelForZone(timezone, locale),
                })}
              </Label>
              <div className="grid gap-3 sm:grid-cols-[1fr_8rem_auto]">
                <div className="space-y-2">
                  <Label htmlFor="newDate">{t.create.form.datetimeDate}</Label>
                  <DateField
                    id="newDate"
                    value={newDate}
                    today={suggestedRange.start}
                    invalid={datesMissing}
                    describedBy={datesDescribedBy}
                    onChange={(iso) => {
                      setNewDateOverride(iso);
                      trackCreate("create_date_pick");
                    }}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="newTime">{t.create.form.datetimeTime}</Label>
                  <select
                    id="newTime"
                    value={newTimeMinutes}
                    onChange={(e) => setNewTimeMinutes(Number(e.target.value))}
                    className="flex h-11 w-full rounded-xl border border-slate-200 bg-white px-4 text-base sm:text-sm dark:border-slate-700 dark:bg-slate-950"
                  >
                    {startOptions.map((minutes) => (
                      <option key={minutes} value={minutes}>
                        {formatClockMinutes(minutes)}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex items-end">
                  <Button type="button" variant="secondary" className="w-full" onClick={addDatetime}>
                    {t.create.form.addDatetime}
                  </Button>
                </div>
              </div>
              {specificDatetimes.length === 0 ? (
                <p className="text-sm text-slate-500 dark:text-slate-400">{t.create.form.emptyDatetimes}</p>
              ) : (
                <ul className="space-y-2">
                  {specificDatetimes.map((key) => {
                    const [date, time] = key.split("T");
                    return (
                      <li
                        key={key}
                        className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700"
                      >
                        <span>
                          {formatLocalizedDate(date, locale)} {time}
                        </span>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() =>
                            setSpecificDatetimes((prev) => prev.filter((item) => item !== key))
                          }
                        >
                          {t.create.form.removeDatetime}
                        </Button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          ) : null}
          {datesError}
          </div>

          {dateMode !== "datetimes" ? (
            <>
              <div className="space-y-2">
                <Label>{t.create.form.slotDuration}</Label>
                <div className="grid grid-cols-4 gap-2">
                  {SLOT_DURATION_MINUTES.map((minutes) => (
                    <button
                      key={minutes}
                      type="button"
                      onClick={() => {
                        setSlotDurationOverride(minutes);
                        setTimeEndOverride((current) => {
                          // Untouched end follows the new length. A manual end stays.
                          if (current == null && template == null) return null;
                          const end =
                            current ??
                            template?.timeEndMinutes ??
                            defaultTimeEndMinutes(timeStartMinutes, minutes);
                          if (end <= timeStartMinutes) {
                            return defaultTimeEndMinutes(timeStartMinutes, minutes);
                          }
                          return current;
                        });
                      }}
                      className={`min-h-11 rounded-xl border text-sm font-medium ${
                        slotDuration === minutes
                          ? "border-emerald-600 bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200"
                          : "border-slate-200 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-900"
                      }`}
                    >
                      {fmt(t.create.form.durationMinutes, { count: minutes })}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <Label>
                  {fmt(t.create.form.timeWindow, {
                    zone: labelForZone(timezone, locale),
                  })}
                </Label>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="timeStart">{t.create.form.timeStart}</Label>
                    <select
                      id="timeStart"
                      value={timeStartMinutes}
                      onChange={(e) => {
                        const next = Number(e.target.value);
                        trackCreate("create_time_change");
                        setTimeStartOverride(next);
                        setTimeEndOverride((current) => {
                          const auto = defaultTimeEndMinutes(next, slotDuration);
                          // Untouched end is derived from start + slot length.
                          if (current == null && template == null) return null;
                          const end = current ?? template?.timeEndMinutes ?? auto;
                          if (end <= next) return auto;
                          return current;
                        });
                      }}
                      className="flex h-11 w-full rounded-xl border border-slate-200 bg-white px-4 text-base sm:text-sm dark:border-slate-700 dark:bg-slate-950"
                    >
                      {startOptions.map((minutes) => (
                        <option key={minutes} value={minutes}>
                          {formatClockMinutes(minutes)}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="timeEnd">{t.create.form.timeEnd}</Label>
                    <select
                      id="timeEnd"
                      value={timeEndMinutes}
                      onChange={(e) => {
                        trackCreate("create_time_change");
                        setTimeEndOverride(Number(e.target.value));
                      }}
                      className="flex h-11 w-full rounded-xl border border-slate-200 bg-white px-4 text-base sm:text-sm dark:border-slate-700 dark:bg-slate-950"
                    >
                      {endOptions.map((minutes) => (
                        <option key={minutes} value={minutes}>
                          {formatClockMinutes(minutes)}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>
            </>
          ) : null}
          </>
          ) : (
            <div
              ref={datesSectionRef}
              data-create-dates=""
              className="scroll-mt-24 scroll-mb-40 space-y-4"
            >
              {fixedBlocks.map((block, index) => {
                const endChoices = listHalfHourMinutes(true).filter(
                  (minutes) => minutes > block.startMinutes,
                );
                return (
                  <div
                    key={`${block.date}-${index}`}
                    data-fixed-date={block.date}
                    className="space-y-3 rounded-2xl border border-slate-200 p-3 dark:border-slate-700"
                  >
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3" data-fixed-fields="">
                      <div className="space-y-2">
                        <Label htmlFor={`fixed-date-${index}`}>{t.create.form.fixedDate}</Label>
                        <DateField
                          id={`fixed-date-${index}`}
                          value={block.date}
                          today={suggestedRange.start}
                          invalid={datesMissing && index === 0}
                          describedBy={index === 0 ? datesDescribedBy : undefined}
                          onChange={(date) => {
                            trackCreate("create_date_pick");
                            setFixedOverride(
                              fixedBlocks.map((item, itemIndex) =>
                                itemIndex === index ? { ...item, date } : item,
                              ),
                            );
                          }}
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor={`fixed-start-${index}`}>{t.create.form.fixedStart}</Label>
                        <select
                          id={`fixed-start-${index}`}
                          value={block.startMinutes}
                          onChange={(event) => {
                            const startMinutes = Number(event.target.value);
                            trackCreate("create_time_change");
                            setFixedOverride(
                              fixedBlocks.map((item, itemIndex) => {
                                if (itemIndex !== index) return item;
                                const endMinutes =
                                  item.endMinutes > startMinutes
                                    ? item.endMinutes
                                    : Math.min(24 * 60, startMinutes + 120);
                                return { ...item, startMinutes, endMinutes };
                              }),
                            );
                          }}
                          className="flex h-11 w-full rounded-xl border border-slate-200 bg-white px-4 text-base sm:text-sm dark:border-slate-700 dark:bg-slate-950"
                        >
                          {listHalfHourMinutes(false).map((minutes) => (
                            <option key={minutes} value={minutes}>
                              {formatClockMinutes(minutes)}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor={`fixed-end-${index}`}>{t.create.form.fixedEnd}</Label>
                        <select
                          id={`fixed-end-${index}`}
                          value={block.endMinutes}
                          onChange={(event) => {
                            const endMinutes = Number(event.target.value);
                            trackCreate("create_time_change");
                            setFixedOverride(
                              fixedBlocks.map((item, itemIndex) =>
                                itemIndex === index ? { ...item, endMinutes } : item,
                              ),
                            );
                          }}
                          className="flex h-11 w-full rounded-xl border border-slate-200 bg-white px-4 text-base sm:text-sm dark:border-slate-700 dark:bg-slate-950"
                        >
                          {endChoices.map((minutes) => (
                            <option key={minutes} value={minutes}>
                              {formatClockMinutes(minutes)}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                    {fixedBlocks.length > 1 ? (
                      <Button
                        type="button"
                        variant="ghost"
                        className="w-full"
                        onClick={() => {
                          setFixedOverride(fixedBlocks.filter((_, itemIndex) => itemIndex !== index));
                        }}
                      >
                        {t.create.form.removeFixed}
                      </Button>
                    ) : null}
                  </div>
                );
              })}
              {fixedBlocks.length < MAX_FIXED_BLOCKS ? (
                <Button
                  type="button"
                  variant="secondary"
                  className="w-full"
                  onClick={() => {
                    const last = fixedBlocks[fixedBlocks.length - 1];
                    if (!last) return;
                    setFixedOverride([
                      ...fixedBlocks,
                      { ...last, date: addCalendarDays(last.date, 1) },
                    ]);
                  }}
                >
                  {t.create.form.addFixed}
                </Button>
              ) : null}
              {datesError}
            </div>
          )}
          </fieldset>

          <CandidateGridPreview
            lead={
              edit
                ? previewModel.structural
                  ? t.create.edit.previewLead
                  : t.create.edit.previewCurrent
                : intent === "fixed"
                  ? t.create.form.previewLeadFixed
                  : t.create.form.previewLead
            }
            empty={intent === "fixed" ? t.create.form.previewEmptyFixed : t.create.form.previewEmpty}
            error={
              previewModel.error
                ? createErrorText(previewModel.error, t.create.errors)
                : null
            }
            keys={previewModel.keys}
            durationByKey={
              intent === "fixed"
                ? Object.fromEntries(
                    fixedBlocks.flatMap((block) => {
                      const span = block.endMinutes - block.startMinutes;
                      // A zero-length block has no range to print.
                      if (span <= 0) return [];
                      const key = `${block.date}T${formatClockMinutes(block.startMinutes)}`;
                      return [[key, span] as const];
                    }),
                  )
                : undefined
            }
            durationMinutes={intent === "fixed" ? undefined : slotDuration}
          />
          {showSlotEditor && edit ? (
            <div
              onKeyDown={(event) => {
                // Enter in a date field must add a time, not save the title.
                if (event.key !== "Enter") return;
                if (event.target instanceof HTMLButtonElement) return;
                event.preventDefault();
              }}
            >
              <EditCandidates
                eventId={edit.eventId}
                organizerKey={edit.organizerKey}
                embedded
              />
            </div>
          ) : null}
          </>

          {intent === "schedule" ? (
            <>
              {maybeConfirmOpen ? (
                <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/40 p-4 sm:items-center">
                  <div
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="allow-maybe-confirm-title"
                    data-maybe-confirm=""
                    className="w-full max-w-md rounded-2xl border border-amber-300 bg-amber-50 px-4 py-4 shadow-lg dark:border-amber-800 dark:bg-amber-950"
                  >
                    <p
                      id="allow-maybe-confirm-title"
                      className="text-sm leading-6 text-amber-950 dark:text-amber-50"
                    >
                      {t.create.form.allowMaybeConfirm}
                    </p>
                    <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:justify-end">
                      <Button
                        type="button"
                        variant="secondary"
                        onClick={() => setMaybeConfirmOpen(false)}
                      >
                        {t.create.form.allowMaybeCancel}
                      </Button>
                      <Button
                        ref={maybeTurnOffRef}
                        type="button"
                        onClick={() => {
                          setAllowMaybe(false);
                          setMaybeConfirmOpen(false);
                        }}
                      >
                        {t.create.form.allowMaybeTurnOff}
                      </Button>
                    </div>
                  </div>
                </div>
              ) : null}
              <SettingSwitch
                id="allow-maybe"
                label={t.create.form.allowMaybeLabel}
                hint={t.create.form.allowMaybeHint}
                checked={allowMaybe}
                onCheckedChange={requestAllowMaybe}
              />
            </>
          ) : null}

          {hideConfirm ? (
            <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/40 p-4 sm:items-center">
              <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="hide-answers-title"
                data-hide-answers-confirm=""
                className="w-full max-w-md rounded-2xl border border-amber-300 bg-amber-50 px-4 py-4 shadow-lg dark:border-amber-800 dark:bg-amber-950"
              >
                <p
                  id="hide-answers-title"
                  className="text-sm leading-6 text-amber-950 dark:text-amber-50"
                >
                  {fmt(t.create.edit.hideAnswersConfirm, {
                    people: hideConfirm.people,
                    slots: hideConfirm.slots,
                  })}
                </p>
                <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:justify-end">
                  <Button
                    type="button"
                    variant="secondary"
                    autoFocus
                    onClick={() => setHideConfirm(null)}
                  >
                    {t.create.edit.hideAnswersCancel}
                  </Button>
                  <Button
                    type="button"
                    onClick={() => {
                      const pending = hideConfirm.body;
                      setHideConfirm(null);
                      void (async () => {
                        try {
                          const saved = await saveEvent(pending);
                          // Failure re-enables. Success stays pending until the next page opens.
                          if (!saved) setLoading(false);
                        } catch {
                          inFlightRef.current = false;
                          setLoading(false);
                          setError(t.create.errors.generic);
                        }
                      })();
                    }}
                  >
                    {t.create.edit.hideAnswersSave}
                  </Button>
                </div>
              </div>
            </div>
          ) : null}

          <div ref={submitAnchorRef} className="space-y-3">
            {error ? (
              <p
                role="alert"
                className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-300"
              >
                {error}
              </p>
            ) : null}
            <Button
              type="submit"
              className={
                (edit && !datesUnderBar) ||
                (!edit && submitOffscreen && !datesUnderBar && !hintUnderBar)
                  ? "hidden w-full sm:inline-flex"
                  : "w-full"
              }
              disabled={loading}
              aria-busy={loading}
            >
              {submitLabel}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
    {edit && !datesUnderBar ? (
      <div
        data-edit-save-bar=""
        className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 px-4 py-3 shadow-[0_-8px_24px_rgba(15,23,42,0.08)] backdrop-blur sm:hidden dark:border-slate-800 dark:bg-slate-950/95 dark:shadow-[0_-8px_24px_rgba(0,0,0,0.45)]"
      >
        <div className="mx-auto flex w-full max-w-2xl flex-col gap-2">
          {error ? (
            <p className="text-sm text-red-700 dark:text-red-300">{error}</p>
          ) : null}
          <Button
            type="submit"
            form="create-event-form"
            className="w-full"
            disabled={loading}
            aria-busy={loading}
          >
            {submitLabel}
          </Button>
        </div>
      </div>
    ) : submitOffscreen && !datesUnderBar && !hintUnderBar ? (
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 px-4 py-3 shadow-[0_-8px_24px_rgba(15,23,42,0.08)] backdrop-blur sm:hidden dark:border-slate-800 dark:bg-slate-950/95 dark:shadow-[0_-8px_24px_rgba(0,0,0,0.45)]">
        <div className="mx-auto flex w-full max-w-2xl flex-col gap-2">
          {error ? (
            <p className="text-sm text-red-700 dark:text-red-300">{error}</p>
          ) : null}
          <Button
            type="submit"
            form="create-event-form"
            className="w-full"
            disabled={loading}
            aria-busy={loading}
          >
            {submitLabel}
          </Button>
        </div>
      </div>
    ) : null}
    {edit ? (
      <div
        className={`mt-4 flex flex-col gap-6 ${
          !datesUnderBar ? "pb-32 sm:pb-0" : ""
        }`}
      >
        <InternalLink
          href={`${eventPath(edit.eventId, locale, "/results")}?key=${encodeURIComponent(edit.organizerKey)}`}
          className="inline-flex min-h-11 items-center text-sm font-medium text-slate-700 underline-offset-2 hover:underline dark:text-slate-200"
        >
          {t.create.edit.backToResults}
        </InternalLink>
      </div>
    ) : null}
    </>
  );
}

/** Create event page wrapper. @example export default function CreatePage() */
function CreatePageContent() {
  return (
    <div className="mx-auto max-w-2xl px-4 pt-3 pb-6 sm:px-6 sm:py-10">
      <CreateEventForm />
    </div>
  );
}

/** Create event page wrapper. Query prefill suspends until the URL is ready. */
export default function CreatePage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-2xl px-4 py-10 text-sm text-slate-500 dark:text-slate-400">…</div>
      }
    >
      <CreatePageContent />
    </Suspense>
  );
}
