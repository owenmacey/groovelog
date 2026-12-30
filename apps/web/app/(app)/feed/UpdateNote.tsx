"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { X } from "lucide-react";
import { trpc } from "@/lib/trpc";

const SEEN_KEY = "groovelog:note:comments";
/** Anyone who joined after this agreed to the new Terms when they signed up. */
const CHANGED_AT = new Date("2026-12-26T00:00:00Z");

const link = "font-semibold underline decoration-border-strong underline-offset-4 hover:decoration-text-primary";

/** Tells existing members that comments are here and the Terms changed with them, until they close it. `children` take its place after that, so notes never stack up. */
export function UpdateNote({ children }: { children: React.ReactNode }) {
  const { data: me } = trpc.auth.me.useQuery();
  const [open, setOpen] = useState<boolean | null>(null);

  useEffect(() => {
    try {
      setOpen(window.localStorage.getItem(SEEN_KEY) === null);
    } catch {
      // Storage is blocked, so closing it couldn't be remembered. Show it anyway.
      setOpen(true);
    }
  }, []);

  if (open === null || !me) return null;
  if (!open || new Date(me.createdAt) >= CHANGED_AT) return <>{children}</>;

  function close() {
    setOpen(false);
    try {
      window.localStorage.setItem(SEEN_KEY, "1");
    } catch {
      // Closed for now.
    }
  }

  return (
    <aside aria-label="What’s new" className="mb-6 flex items-start gap-2 rounded-sm border border-border-default bg-bg-surface py-2 pl-4 pr-2">
      <p className="min-w-0 flex-1 py-2 text-[15px] leading-relaxed text-text-primary">
        You can now comment on people’s reviews. We’ve updated our{" "}
        <Link href="/terms" className={link}>
          Terms
        </Link>{" "}
        and{" "}
        <Link href="/privacy" className={link}>
          Privacy Policy
        </Link>{" "}
        to cover it.
      </p>
      <button
        type="button"
        onClick={close}
        aria-label="Close this note"
        className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-sm text-text-secondary transition-colors hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-gold"
      >
        <X className="h-5 w-5" aria-hidden />
      </button>
    </aside>
  );
}
