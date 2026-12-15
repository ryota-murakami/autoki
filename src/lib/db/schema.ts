import { sqliteTable, text, integer, index, uniqueIndex } from "drizzle-orm/sqlite-core";

export const events = sqliteTable(
  "events",
  {
    id: text("id").primaryKey(),
    title: text("title").notNull(),
    organizerTimezone: text("organizer_timezone").notNull(),
    dateMode: text("date_mode", {
      enum: ["range", "specific", "datetimes", "fixed"],
    }).notNull(),
    rangeStart: text("range_start"),
    rangeEnd: text("range_end"),
    specificDays: text("specific_days"),
    timeStart: integer("time_start").notNull(),
    timeEnd: integer("time_end").notNull(),
    slotDurationMinutes: integer("slot_duration_minutes"),
    timeStartMinutes: integer("time_start_minutes"),
    timeEndMinutes: integer("time_end_minutes"),
    specificDatetimes: text("specific_datetimes"),
    organizerKey: text("organizer_key").notNull(),
    /** Organizer-local slot key (`YYYY-MM-DDTHH` or `YYYY-MM-DDTHH:mm`), or null. */
    confirmedSlot: text("confirmed_slot"),
    /**
     * JSON array of `{ slotKey, addedAt }` for candidates added after creation.
     * Null on events that have never been edited.
     */
    addedSlots: text("added_slots"),
    /**
     * JSON array of original slot keys the organizer removed.
     * Null until the first removal of a generated slot.
     */
    removedSlots: text("removed_slots"),
    /**
     * `0` hides たぶん on a schedule poll. Null and `1` keep it, so rows from
     * before this column still allow たぶん. Fixed attendance ignores the flag.
     */
    allowMaybe: integer("allow_maybe"),
    /**
     * UUID from one create-form mount. A repeat POST with the same key inside
     * the idempotency window returns this row. Null when the client omitted it,
     * and on rows from before the column existed.
     */
    idempotencyKey: text("idempotency_key"),
    /**
     * JSON array of `yyyy-MM-dd` days inside a range that are not candidates.
     * Null means every day from `range_start` through `range_end` is included,
     * which is every row from before this column existed.
     */
    excludedDays: text("excluded_days"),
    createdAt: text("created_at").notNull(),
  },
  (table) => [uniqueIndex("events_idempotency_key_idx").on(table.idempotencyKey)],
);

export const availabilities = sqliteTable(
  "availabilities",
  {
    id: text("id").primaryKey(),
    eventId: text("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    displayName: text("display_name").notNull(),
    slots: text("slots").notNull(),
    createdAt: text("created_at").notNull(),
  },
  (table) => [index("availabilities_event_id_idx").on(table.eventId)],
);

export const analyticsEvents = sqliteTable(
  "analytics_events",
  {
    id: text("id").primaryKey(),
    type: text("type").notNull(),
    metadata: text("metadata"),
    visitorId: text("visitor_id"),
    path: text("path"),
    referrerHost: text("referrer_host"),
    uaClass: text("ua_class"),
    internal: integer("internal"),
    utmSource: text("utm_source"),
    utmMedium: text("utm_medium"),
    utmCampaign: text("utm_campaign"),
    /** Landing `?ref=` or `producthunt` when the referrer is producthunt.com. */
    ref: text("ref"),
    /** Primary Accept-Language subtag (`ja`, `en`). The raw header is not stored. */
    language: text("language"),
    /** ISO 3166-1 alpha-2 from `x-vercel-ip-country`. Never an IP address. */
    country: text("country"),
    createdAt: text("created_at").notNull(),
  },
  (table) => [
    index("analytics_events_type_idx").on(table.type),
    index("analytics_events_created_at_idx").on(table.createdAt),
    index("analytics_events_visitor_id_idx").on(table.visitorId),
    index("analytics_events_path_idx").on(table.path),
  ],
);

export type Event = typeof events.$inferSelect;
export type NewEvent = typeof events.$inferInsert;
export type Availability = typeof availabilities.$inferSelect;
export type AnalyticsEvent = typeof analyticsEvents.$inferSelect;
