"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { trpc } from "@/lib/trpc";

/** Asks for the email to be confirmed, until it is. Nothing is held back in the meantime. */
export function ConfirmEmailNote() {
  const utils = trpc.useUtils();
  // Checked again on coming back to the tab, which is usually straight after pressing the button in the email.
  const { data: status } = trpc.auth.emailStatus.useQuery(undefined, { refetchOnWindowFocus: "always", retry: false });
  const [fixing, setFixing] = useState(false);
  const send = trpc.auth.sendConfirmation.useMutation({
    onSuccess: () => {
      toast.success("Sent. Check your inbox.");
      void utils.auth.emailStatus.invalidate();
    },
    onError: (err) => toast.error(err.data?.code === "INTERNAL_SERVER_ERROR" ? "That email didn’t send. Try again in a few minutes." : err.message),
  });

  if (!status || status.confirmed) return null;

  return (
    <aside aria-label="Confirm your email" className="mb-6 rounded-sm border border-border-default bg-bg-surface p-4">
      <p className="text-[15px] leading-relaxed text-text-primary">Confirm your email so you can get back in if you forget your password.</p>
      {fixing ? (
        <FixAddress current={status.email} onClose={() => setFixing(false)} />
      ) : (
        <>
          <p className="mt-1 break-words text-[15px] leading-relaxed text-text-secondary">
            {status.sent ? "We sent a link to " : "Your address is "}
            <span className="font-semibold text-text-primary">{status.email}</span>.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button variant="secondary" className="h-12 rounded-sm px-4 text-[15px] font-semibold sm:h-11" loading={send.isPending} onClick={() => send.mutate()}>
              {status.sent ? "Send it again" : "Send me a link"}
            </Button>
            <Button variant="ghost" className="h-12 rounded-sm px-4 text-[15px] font-semibold sm:h-11" onClick={() => setFixing(true)}>
              Fix the address
            </Button>
          </div>
        </>
      )}
    </aside>
  );
}

function FixAddress({ current, onClose }: { current: string; onClose: () => void }) {
  const utils = trpc.useUtils();
  const [email, setEmail] = useState(current);
  const [password, setPassword] = useState("");
  const change = trpc.auth.changeEmail.useMutation({
    onSuccess: async ({ sent }) => {
      if (sent) toast.success("Address changed. Check your inbox for the link.");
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
      className="mt-4 space-y-4"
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
