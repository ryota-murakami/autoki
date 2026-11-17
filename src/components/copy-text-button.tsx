"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { ShareClickPlacement } from "@/lib/analytics-client";

/**
 * Copies a sample invite the host can paste into LINE, Slack, or a group chat.
 *
 * Use-case pages render this next to the sample. It does not send the message.
 * Clipboard can fail in a non-secure context, and then the button stays put
 * so the visitor can still select the text.
 *
 * @param text - The message, including the placeholder for the link.
 * @param label - Idle button label.
 * @param copiedLabel - Label shown for a moment after a successful copy.
 * @example
 * ```tsx
 * <CopyTextButton text={sample} label="文面をコピー" copiedLabel="コピーしました" />
 * ```
 */
export function CopyTextButton({
  text,
  label,
  copiedLabel,
  variant = "secondary",
  className,
  onCopied,
  track,
  sharePlacement,
  shareChannel,
}: {
  text: string;
  label: string;
  copiedLabel: string;
  /** Confirmed-time share uses the primary style. Sample invites stay secondary. */
  variant?: "default" | "secondary";
  className?: string;
  /** Runs after the clipboard write succeeds. A denied clipboard does not call this. */
  onCopied?: () => void;
  /** Rendered as `data-track` so tests can see which copy this button records. */
  track?: string;
  /** `data-share-placement`. Omitted on the decided-time paste. */
  sharePlacement?: ShareClickPlacement;
  /** `data-share-channel`. Omitted on the decided-time paste. */
  shareChannel?: "copy" | "line" | "x" | "native";
}) {
  const [copied, setCopied] = useState(false);

  return (
    <Button
      type="button"
      variant={variant}
      className={className}
      data-track={track}
      data-share-placement={sharePlacement}
      data-share-channel={shareChannel}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
          onCopied?.();
        } catch {
          setCopied(false);
        }
      }}
    >
      {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
      {copied ? copiedLabel : label}
    </Button>
  );
}
