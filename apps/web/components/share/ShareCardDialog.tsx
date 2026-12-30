"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, Download, Link2, Share2, X } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

/**
 * Preview of an entry's share card (rendered by /api/card/[entryId]) with ways to get it out:
 * the phone's own share sheet (Instagram, Messages, WhatsApp…), a download, or the entry link.
 */
export function ShareCardDialog({
  entryId,
  albumTitle,
  onClose,
}: {
  entryId: string;
  albumTitle: string;
  onClose: () => void;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const [canShareFiles, setCanShareFiles] = useState(false);
  const [copied, setCopied] = useState(false);
  const [sharing, setSharing] = useState(false);
  const cardUrl = `/api/card/${entryId}`;
  const entryUrl = typeof window !== "undefined" ? `${window.location.origin}/entry/${entryId}` : `/entry/${entryId}`;

  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  useEffect(() => {
    panelRef.current?.focus();
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    // Capture phase + stop, so Escape closes only this dialog, not a sheet open underneath it.
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopImmediatePropagation();
      onCloseRef.current();
    };
    window.addEventListener("keydown", onKey, true);
    // Sharing an image file is a phone thing (and Safari on Mac); elsewhere we offer download.
    try {
      const probe = new File([new Blob()], "x.png", { type: "image/png" });
      setCanShareFiles(typeof navigator.canShare === "function" && navigator.canShare({ files: [probe] }));
    } catch {
      setCanShareFiles(false);
    }
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey, true);
    };
  }, []);

  async function shareImage() {
    setSharing(true);
    try {
      const blob = await (await fetch(cardUrl)).blob();
      const file = new File([blob], `groovelog-${entryId}.png`, { type: "image/png" });
      await navigator.share({ files: [file], text: `My rating of ${albumTitle} on Groovelog: ${entryUrl}` });
    } catch (err) {
      // Closing the share sheet throws AbortError; that's not a failure.
      if (!(err instanceof DOMException && err.name === "AbortError")) toast.error("Couldn’t share the card. Try downloading it instead.");
    } finally {
      setSharing(false);
    }
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(entryUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Couldn’t copy the link.");
    }
  }

  const action =
    "inline-flex h-11 items-center justify-center gap-2 rounded-sm px-4 text-[15px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-gold disabled:opacity-60";

  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center sm:items-center" role="dialog" aria-modal="true" aria-label="Share card">
      <button type="button" aria-label="Close" tabIndex={-1} onClick={onClose} className="sheet-backdrop absolute inset-0 cursor-default bg-[rgba(13,12,10,0.8)]" />
      <div
        ref={panelRef}
        tabIndex={-1}
        className="sheet-panel relative flex max-h-full w-full flex-col overflow-y-auto border border-border-default bg-bg-surface p-5 focus:outline-none sm:max-w-[26rem] sm:p-6"
      >
        <div className="flex items-center justify-between gap-4">
          <h2 className="font-display text-xl font-bold tracking-[-0.01em] text-text-primary">Share your rating</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="-mr-2 inline-flex h-10 w-10 items-center justify-center rounded-sm text-text-secondary transition-colors hover:bg-bg-elevated hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-gold"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="relative mt-4 aspect-[4/5] w-full overflow-hidden bg-bg-base">
          {!loaded && !failed && <div className="absolute inset-0 animate-pulse bg-bg-elevated" aria-label="Drawing your card" />}
          {failed ? (
            <p className="absolute inset-0 flex items-center justify-center p-6 text-center text-sm text-text-secondary">
              Couldn’t draw the card just now. Try again in a minute.
            </p>
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={cardUrl}
              alt={`Share card for ${albumTitle}`}
              onLoad={() => setLoaded(true)}
              onError={() => setFailed(true)}
              className={cn("h-full w-full object-cover transition-opacity duration-300", loaded ? "opacity-100" : "opacity-0")}
            />
          )}
        </div>

        <div className={cn("mt-4 grid gap-2", canShareFiles ? "grid-cols-2" : "grid-cols-1")}>
          {canShareFiles && (
            <button type="button" onClick={shareImage} disabled={!loaded || sharing} className={cn(action, "bg-accent-gold text-text-inverse hover:bg-accent-amber")}>
              <Share2 className="h-4 w-4" aria-hidden />
              Share
            </button>
          )}
          <a
            href={`${cardUrl}?download=1`}
            download
            aria-disabled={!loaded}
            className={cn(
              action,
              canShareFiles
                ? "border border-border-default bg-bg-elevated text-text-primary hover:border-border-strong"
                : "bg-accent-gold text-text-inverse hover:bg-accent-amber",
              !loaded && "pointer-events-none opacity-60"
            )}
          >
            <Download className="h-4 w-4" aria-hidden />
            Download
          </a>
        </div>
        <button type="button" onClick={copyLink} className={cn(action, "mt-2 text-text-secondary hover:text-text-primary")}>
          {copied ? <Check className="h-4 w-4 text-accent-gold" aria-hidden /> : <Link2 className="h-4 w-4" aria-hidden />}
          {copied ? "Link copied" : "Copy link to this entry"}
        </button>
      </div>
    </div>
  );
}

/** A button that opens the share dialog. */
export function ShareCardButton({
  entryId,
  albumTitle,
  className,
  children,
}: {
  entryId: string;
  albumTitle: string;
  className?: string;
  children?: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={className}>
        {children ?? (
          <>
            <Share2 className="h-4 w-4" aria-hidden />
            Share
          </>
        )}
      </button>
      {/* On the body: the button can sit in a sticky column, which would trap it under the rest of the page. */}
      {open && createPortal(<ShareCardDialog entryId={entryId} albumTitle={albumTitle} onClose={() => setOpen(false)} />, document.body)}
    </>
  );
}
