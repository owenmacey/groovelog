"use client";

import { useEffect, useState } from "react";
import { Check, Copy, Share2 } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

/** The text that goes out with an invite link (share sheet, copied message). */
export const INVITE_MESSAGE = "I’m rating albums track by track on Groovelog. Want to rate some with me?";

/** Your personal invite link (/join/<username>) with copy and, on phones, the native share sheet. */
export function InviteLinkBox({ username, compact = false }: { username: string; compact?: boolean }) {
  const [origin, setOrigin] = useState("");
  const [copied, setCopied] = useState(false);
  const [canShare, setCanShare] = useState(false);

  useEffect(() => {
    setOrigin(window.location.origin);
    setCanShare(typeof navigator.share === "function");
  }, []);

  const url = `${origin}/join/${username}`;
  const shown = url.replace(/^https?:\/\//, "");

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Couldn’t copy the link.");
    }
  }

  async function share() {
    try {
      await navigator.share({ title: "Groovelog", text: INVITE_MESSAGE, url });
    } catch (err) {
      if (!(err instanceof DOMException && err.name === "AbortError")) copy();
    }
  }

  const btn =
    "inline-flex shrink-0 items-center justify-center gap-2 rounded-sm px-4 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-gold";

  return (
    <div className={cn("flex flex-wrap gap-2", compact ? "" : "sm:flex-nowrap")}>
      <div className={cn("flex h-12 min-w-0 flex-1 items-center rounded-sm border border-border-default bg-bg-elevated px-4", !compact && "basis-full sm:basis-auto")}>
        <span className="truncate font-mono text-sm text-text-primary">{origin ? shown : `…/join/${username}`}</span>
      </div>
      <button type="button" onClick={copy} className={cn(btn, "h-12 border border-border-default bg-bg-elevated text-text-primary hover:border-border-strong")}>
        {copied ? <Check className="h-4 w-4 text-accent-gold" aria-hidden /> : <Copy className="h-4 w-4" aria-hidden />}
        {copied ? "Copied" : "Copy"}
      </button>
      {canShare && (
        <button type="button" onClick={share} className={cn(btn, "h-12 bg-accent-gold text-text-inverse hover:bg-accent-amber")}>
          <Share2 className="h-4 w-4" aria-hidden />
          Share
        </button>
      )}
    </div>
  );
}
