"use client";

import { useSyncExternalStore } from "react";
import { Share2 } from "lucide-react";
import { CopyTextButton } from "@/components/copy-text-button";
import { buttonVariants } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { useI18n } from "@/lib/i18n/provider";
import { formatMessage } from "@/lib/i18n/messages";
import { trackClientEvent, trackShareClick, type ShareClickChannel, type ShareClickPlacement } from "@/lib/analytics-client";
import {
  answerSharePath,
  confirmedEventShareUrl,
  eventIdFromEventPath,
  eventShareUrl,
  lineShareHref,
  xShareHref,
  type ShareChannel,
} from "@/lib/share-links";
import { useWindowOrigin } from "@/lib/use-window-origin";

/** The share sheet does not appear or disappear during a visit. */
function subscribeShareSupport() {
  return () => {};
}

/**
 * Whether this browser can open the native share sheet for a page URL.
 *
 * {@link EventShareActions} calls this so the button is absent on desktop
 * browsers that have no share target. The server snapshot is false, matching
 * {@link useWindowOrigin}, so the first HTML does not include the button.
 *
 * @returns true when `navigator.share` can take a URL.
 */
function shareSupportSnapshot(): boolean {
  if (typeof navigator.share !== "function") return false;
  // Older browsers implement share without canShare.
  if (typeof navigator.canShare !== "function") return true;
  try {
    return navigator.canShare({ url: window.location.href });
  } catch {
    return false;
  }
}

function shareSupportServerSnapshot(): boolean {
  return false;
}

/**
 * LINE, X, the device share sheet, and a paste-ready invite.
 *
 * The created page renders this under the share field. The results page
 * passes `messages` after the organizer confirms a time, so the same buttons
 * send the decided-time wording. Each channel gets its own `utm_source`.
 * The invite text uses the copy URL, because pasting into a chat is a copy.
 *
 * @param path - Locale event path without a query, from {@link eventPath}.
 * @param title - Event name. Empty only when the event has no title.
 * @param intent - `fixed` asks for 参加 / 不参加 / 未定. Schedule asks for free times. Ignored when `messages` is set.
 * @param messages - Replaces the invite lines. {@link ConfirmedSchedule} passes the decided-time wording.
 * @param purpose - `confirm` tags links with medium `confirm` and records a copy of that message.
 * @param placement - Which screen holds the buttons. Recorded on `share_click`.
 * @example
 * ```tsx
 * <EventShareActions path="/e/abc" title="忘年会" intent="schedule" placement="created" />
 * ```
 */
export function EventShareActions({
  path,
  title,
  intent = "schedule",
  messages,
  purpose = "invite",
  placement,
}: {
  path: string;
  title: string;
  intent?: "schedule" | "fixed";
  messages?: {
    shareText: string;
    invite: string;
    inviteLabel: string;
  };
  /** Decided-time card. The first invite on the created page stays `invite`. */
  purpose?: "invite" | "confirm";
  /** Screen that owns the buttons. The decided-time paste does not emit `share_click`. */
  placement: ShareClickPlacement;
}) {
  const { t } = useI18n();
  const origin = useWindowOrigin();
  const answerPath = answerSharePath(path);
  const eventId = eventIdFromEventPath(answerPath);

  const recordShare = (channel: ShareClickChannel) => {
    // The decided-time paste is confirm_share_copy. Counting it here would record one copy twice.
    if (placement === "confirm" && channel === "copy") return;
    trackShareClick({ eventId, placement, channel, path: answerPath });
  };
  const canWebShare = useSyncExternalStore(
    subscribeShareSupport,
    shareSupportSnapshot,
    shareSupportServerSnapshot,
  );

  const trackedUrl = (source: ShareChannel) =>
    purpose === "confirm"
      ? confirmedEventShareUrl(origin, path, source)
      : eventShareUrl(origin, path, source);
  const copyUrl = trackedUrl("copy");
  const lineHref = origin ? lineShareHref(trackedUrl("line")) : "";
  // A confirmed time replaces both the schedule and the attendance invite.
  const fixed = !messages && intent === "fixed";
  const shareText =
    messages?.shareText ??
    (title
      ? formatMessage(fixed ? t.create.success.shareTextFixed : t.create.success.shareText, {
          title,
        })
      : fixed
        ? t.create.success.shareTextFixedPlain
        : t.create.success.shareTextPlain);
  const xHref = origin ? xShareHref(trackedUrl("x"), shareText) : "";
  const invite =
    messages?.invite ??
    formatMessage(
      title
        ? fixed
          ? t.create.success.inviteWithTitleFixed
          : t.create.success.inviteWithTitle
        : fixed
          ? t.create.success.inviteFixed
          : t.create.success.invite,
      {
        title,
        url: copyUrl,
      },
    );
  const inviteLabel = messages?.inviteLabel ?? t.create.success.inviteLabel;

  const shareNative = async () => {
    recordShare("native");
    const url =
      purpose === "confirm"
        ? confirmedEventShareUrl(window.location.origin, path, "webshare")
        : eventShareUrl(window.location.origin, path, "webshare");
    try {
      await navigator.share({
        title: title || undefined,
        text: shareText,
        url,
      });
    } catch {
      // Dismissing the sheet rejects. That is not a failed page.
    }
  };

  const channels = (
    <div className="grid grid-cols-2 gap-2">
      <ShareAnchor
        href={lineHref}
        label={t.create.success.shareOnLine}
        placement={placement}
        channel="line"
        onClick={() => recordShare("line")}
      />
      <ShareAnchor
        href={xHref}
        label={t.create.success.shareOnX}
        placement={placement}
        channel="x"
        onClick={() => recordShare("x")}
      />
      {canWebShare ? (
        <button
          type="button"
          onClick={shareNative}
          data-track="share_click"
          data-share-placement={placement}
          data-share-channel="native"
          className={buttonVariants({
            variant: "outline",
            className: "col-span-2 w-full",
          })}
        >
          <Share2 className="h-4 w-4" aria-hidden />
          {t.create.success.shareNative}
        </button>
      ) : null}
    </div>
  );
  const inviteBody = invite.split(copyUrl).join("").trim();
  const paste = (
    <div className="space-y-2">
      <Label>{inviteLabel}</Label>
      <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm leading-6 text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
        <p className="whitespace-pre-wrap break-words">{inviteBody}</p>
        <p
          data-invite-url=""
          className="mt-2 truncate font-mono text-xs leading-5 whitespace-nowrap [overflow-wrap:normal]"
        >
          {copyUrl}
        </p>
      </div>
      <CopyTextButton
        text={invite}
        label={t.create.success.copyInvite}
        copiedLabel={t.create.success.copied}
        variant={messages ? "default" : "secondary"}
        className={messages ? "w-full" : undefined}
        track={purpose === "confirm" ? "confirm_share_copy" : "share_click"}
        sharePlacement={purpose === "confirm" ? undefined : placement}
        shareChannel={purpose === "confirm" ? undefined : "copy"}
        onCopied={
          purpose === "confirm"
            ? () => {
                trackClientEvent("confirm_share_copy", { path });
              }
            : () => {
                recordShare("copy");
              }
        }
      />
    </div>
  );

  return (
    <div className="space-y-4" data-share-placement={placement}>
      {/* The decided message is what gets pasted into LINE. Channel buttons follow it. */}
      {purpose === "confirm" ? (
        <>
          {paste}
          {channels}
        </>
      ) : (
        <>
          {channels}
          {paste}
        </>
      )}
    </div>
  );
}

/**
 * Outline button that opens a share endpoint once the origin is known.
 *
 * SSR has no origin, so the control stays inert until {@link useWindowOrigin}
 * fills in. A missing href must not navigate to the event page itself.
 *
 * @param href - Absolute LINE or X URL, or `""` before hydration.
 * @param label - Button text.
 * @param placement - Screen recorded on `share_click`.
 * @param channel - `line` or `x`.
 * @param onClick - Records the click. Absent until the origin is known.
 */
function ShareAnchor({
  href,
  label,
  placement,
  channel,
  onClick,
}: {
  href: string;
  label: string;
  placement: ShareClickPlacement;
  channel: "line" | "x";
  onClick?: () => void;
}) {
  const className = buttonVariants({ variant: "outline", className: "w-full" });
  const track = {
    "data-track": "share_click",
    "data-share-placement": placement,
    "data-share-channel": channel,
  };
  if (!href) {
    return (
      <span aria-disabled="true" className={`${className} opacity-50`} {...track}>
        {label}
      </span>
    );
  }

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={className}
      onClick={onClick}
      {...track}
    >
      {label}
    </a>
  );
}
