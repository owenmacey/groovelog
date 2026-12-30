"use client";

import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";

/** Closed for this visit. Kept here, not in storage, so it stays closed between pages and is back next time the site is opened. */
let closedThisVisit = false;

const lineButton = "h-12 shrink-0 rounded-sm px-2 text-[14px] font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent-gold";

/** One line asking for the email to be confirmed, until it is. Nothing is held back in the meantime. */
export function ConfirmEmailNote() {
  const utils = trpc.useUtils();
  // Checked again on coming back to the tab, which is usually straight after pressing the button in the email.
  const { data: status } = trpc.auth.emailStatus.useQuery(undefined, { refetchOnWindowFocus: "always", retry: false });
  const [closed, setClosed] = useState(closedThisVisit);
  const [fixing, setFixing] = useState(false);
  const send = trpc.auth.sendConfirmation.useMutation({
    onSuccess: () => {
      toast.success(`Sent to ${status?.email}. If you can’t see it, check your junk folder.`, { duration: 8000 });
      void utils.auth.emailStatus.invalidate();
    },
    onError: (err) => toast.error(err.data?.code === "INTERNAL_SERVER_ERROR" ? "That email didn’t send. Try again in a few minutes." : err.message),
  });

  const wanted = !!status && !status.confirmed && !closed;
  if (!status) return null;

  return (
    <Slide open={wanted}>
      <aside aria-label="Confirm your email" className="mb-3 rounded-sm border border-border-default bg-bg-surface">
        <div className="flex items-center pl-3 sm:pl-4">
          <p className="min-w-0 flex-1 truncate text-[14px] text-text-primary">Confirm your email</p>
          <Button variant="ghost" className={cn(lineButton, "text-text-primary")} loading={send.isPending} onClick={() => send.mutate()}>
            {status.sent ? "Resend" : "Send link"}
          </Button>
          <Button variant="ghost" className={lineButton} aria-label="Fix address" aria-expanded={fixing} onClick={() => setFixing(!fixing)}>
            <span>
              Fix<span className="max-[380px]:hidden"> address</span>
            </span>
          </Button>
          <button
            type="button"
            aria-label="Close this note"
            onClick={() => {
              closedThisVisit = true;
              setClosed(true);
            }}
            className="inline-flex h-12 w-11 shrink-0 items-center justify-center rounded-sm text-text-secondary transition-colors hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent-gold"
          >
            <X className="h-4 w-4" aria-hidden />
          </button>
        </div>
        <Slide open={fixing}>
          <FixAddress current={status.email} onClose={() => setFixing(false)} />
        </Slide>
      </aside>
    </Slide>
  );
}

/** Opens and closes by height, so what's below moves along with it instead of jumping. Its contents are gone once it's shut. */
function Slide({ open, children }: { open: boolean; children: React.ReactNode }) {
  const [mounted, setMounted] = useState(false);
  const [grown, setGrown] = useState(false);

  useEffect(() => {
    if (open) {
      setMounted(true);
      // A moment at zero height first, so there's something to grow from.
      const timer = setTimeout(() => setGrown(true), 30);
      return () => clearTimeout(timer);
    }
    setGrown(false);
    const timer = setTimeout(() => setMounted(false), 250);
    return () => clearTimeout(timer);
  }, [open]);

  if (!mounted) return null;
  return (
    <div className={cn("grid transition-[grid-template-rows,opacity] duration-200 ease-out motion-reduce:transition-none", grown ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0")}>
      <div className="min-h-0 overflow-hidden">{children}</div>
    </div>
  );
}

function FixAddress({ current, onClose }: { current: string; onClose: () => void }) {
  const utils = trpc.useUtils();
  const [email, setEmail] = useState(current);
  const [password, setPassword] = useState("");
  const change = trpc.auth.changeEmail.useMutation({
    onSuccess: async ({ sent }) => {
      if (sent) toast.success(`Link sent to ${next}. If you can’t see it, check your junk folder.`, { duration: 8000 });
      else toast.error("Your address is changed, but the email didn’t send. Try sending it again in a few minutes.");
      await Promise.all([utils.auth.emailStatus.invalidate(), utils.auth.me.invalidate()]);
      onClose();
    },
  });
  const code = change.error?.data?.code;
  let message: string | undefined;
  if (change.error?.data?.zodError) message = "Check the address, it doesn’t look right.";
  else if (change.error) message = code && code !== "INTERNAL_SERVER_ERROR" ? change.error.message : "That didn’t save. Try again in a minute.";
  const aboutEmail = code === "CONFLICT" || !!change.error?.data?.zodError;
  const next = email.trim().toLowerCase();

  return (
    <form
      className="space-y-4 border-t border-border-default p-3 sm:p-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (!change.isPending) change.mutate({ email: next, password });
      }}
    >
      <Input label="Email" id="fix-email" type="email" autoComplete="email" autoFocus required maxLength={255} value={email} onChange={(e) => setEmail(e.target.value)} error={aboutEmail ? message : undefined} />
      <Input
        label="Your password"
        id="fix-email-password"
        type="password"
        autoComplete="current-password"
        required
        maxLength={200}
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        hint="You’ll log in with the new address from now on."
        error={aboutEmail ? undefined : message}
      />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant="secondary" className="h-12 rounded-sm px-4 text-[15px] font-semibold sm:h-11" loading={change.isPending} disabled={!password || !next || next === current.toLowerCase()}>
          Save and send the link
        </Button>
        <Button type="button" variant="ghost" className="h-12 rounded-sm px-4 text-[15px] font-semibold sm:h-11" disabled={change.isPending} onClick={onClose}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
