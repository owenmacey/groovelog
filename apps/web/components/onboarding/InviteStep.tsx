"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { toast } from "sonner";
import { InviteLinkBox, INVITE_MESSAGE } from "@/components/share/InviteLinkBox";
import { StepFooter } from "./StepFooter";

/** Last step: your invite link, with the message it goes out with. */
export function InviteStep({
  username,
  finishing,
  finishLabel,
  onBack,
  onFinish,
}: {
  username: string | null;
  finishing: boolean;
  finishLabel: string;
  onBack: () => void;
  onFinish: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const url = typeof window !== "undefined" && username ? `${window.location.origin}/join/${username}` : "";

  async function copyMessage() {
    try {
      await navigator.clipboard.writeText(`${INVITE_MESSAGE} ${url}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Couldn’t copy the message.");
    }
  }

  return (
    <main className="flex min-h-[calc(100dvh-4rem-3px)] flex-col">
      <div className="mx-auto w-full max-w-2xl flex-1 px-5 pb-16 pt-10 sm:px-8 sm:pt-14">
        <p className="font-mono text-xs text-text-secondary">Step 4 of 4</p>
        <h1 className="mt-3 font-display text-[2.5rem] font-bold leading-[1.02] tracking-[-0.03em] text-text-primary [text-wrap:balance] sm:text-5xl">
          Invite a friend or two.
        </h1>
        <p className="mt-4 max-w-[60ch] text-base leading-relaxed text-text-secondary sm:text-lg">
          Send your link to people whose taste you want to see. When they join through it, you’ll follow each other.
        </p>

        {username ? (
          <>
            <div className="mt-8">
              <InviteLinkBox username={username} />
            </div>

            <div className="mt-10">
              <p className="text-sm font-medium text-text-secondary">What they’ll get</p>
              <div className="mt-3 border border-border-default bg-bg-surface p-5">
                <p className="text-[15px] leading-relaxed text-text-primary">{INVITE_MESSAGE}</p>
                <p className="mt-2 truncate font-mono text-sm text-accent-gold">{url.replace(/^https?:\/\//, "") || `…/join/${username}`}</p>
              </div>
              <button
                type="button"
                onClick={copyMessage}
                className="mt-3 inline-flex items-center gap-2 rounded-sm text-sm font-semibold text-text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-gold"
              >
                {copied ? <Check className="h-4 w-4 text-accent-gold" aria-hidden /> : <Copy className="h-4 w-4" aria-hidden />}
                {copied ? "Message copied" : "Copy message and link"}
              </button>
            </div>
          </>
        ) : (
          <div className="mt-8 h-12 animate-pulse rounded-sm bg-bg-surface" />
        )}
      </div>

      <StepFooter onBack={onBack} continueLabel={finishLabel} canContinue loading={finishing} onContinue={onFinish}>
        <p className="text-sm text-text-secondary">You can find your link any time under Invite.</p>
      </StepFooter>
    </main>
  );
}
