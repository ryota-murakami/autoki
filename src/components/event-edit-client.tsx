"use client";

import { useEffect, useState } from "react";
import { CreateEventForm } from "@/app/[locale]/create/page";
import { PageGuide } from "@/components/page-guide";
import type { EventEditView } from "@/lib/event-edit";
import { useI18n } from "@/lib/i18n/provider";

/**
 * Organizer settings screen for an event that already has a share URL.
 *
 * Loads `GET /api/events/:id/edit` with the secret key, then reopens the
 * create form. Without the key this stays on the unauthorized message.
 * Participants never receive that key.
 *
 * @param eventId - Public event id. The URL does not change when settings do.
 * @param organizerKey - Secret from `/e/:id/created` or the results page.
 * @example
 * ```tsx
 * <EventEditClient eventId="abc" organizerKey="secret" />
 * ```
 */
export function EventEditClient({
  eventId,
  organizerKey,
}: {
  eventId: string;
  organizerKey: string | null;
}) {
  const { t } = useI18n();
  const [view, setView] = useState<EventEditView | null>(null);
  const [error, setError] = useState<"unauthorized" | "not_found" | null>(
    () => (organizerKey ? null : "unauthorized"),
  );
  const [loading, setLoading] = useState(() => Boolean(organizerKey));

  useEffect(() => {
    if (!organizerKey) return;
    const key = organizerKey;
    let cancelled = false;

    async function load() {
      try {
        const response = await fetch(
          `/api/events/${eventId}/edit?key=${encodeURIComponent(key)}`,
        );
        if (cancelled) return;
        if (response.status === 401 || response.status === 403) {
          setError("unauthorized");
          return;
        }
        if (!response.ok) {
          setError("not_found");
          return;
        }
        setError(null);
        setView((await response.json()) as EventEditView);
      } catch {
        if (!cancelled) setError("not_found");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [eventId, organizerKey]);

  if (loading) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center text-slate-500 dark:text-slate-400">
        {t.results.loading}
      </div>
    );
  }

  if (error === "unauthorized" || !organizerKey) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center text-slate-500 dark:text-slate-400">
        {t.results.unauthorized}
      </div>
    );
  }

  if (error || !view) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center text-slate-500 dark:text-slate-400">
        {t.results.notFound}
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl px-4 py-6 sm:px-6 sm:py-10">
      <PageGuide title={t.guide.edit.title} steps={t.guide.edit.steps} />
      <CreateEventForm edit={{ ...view, eventId, organizerKey }} />
    </div>
  );
}
