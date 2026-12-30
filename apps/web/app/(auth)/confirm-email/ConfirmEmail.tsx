"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { trpc } from "@/lib/trpc";

const title = "font-display text-[2.5rem] font-bold leading-[1.02] tracking-[-0.03em] text-text-primary";
const about = "mt-3 text-base leading-relaxed text-text-secondary";

/** Waits for a press rather than confirming on arrival: mail scanners open links to check them, and would use this one up. */
export function ConfirmEmail() {
  const token = useSearchParams().get("token") ?? "";
  const { data: me } = trpc.auth.me.useQuery();
  const confirm = trpc.auth.confirmEmail.useMutation();
  const dead = !token || confirm.error?.data?.code === "BAD_REQUEST";

  // A second press of an old link is fine if the first one worked.
  if (confirm.isSuccess || (dead && me?.emailVerified)) {
    return (
      <div role="status">
        <h1 className={title}>Your email is confirmed</h1>
        <p className={about}>If you ever forget your password, we can send you a link to get back in.</p>
        <GoToFeed>Go to Groovelog</GoToFeed>
      </div>
    );
  }

  if (dead) {
    return (
      <div role="alert">
        <h1 className={title}>This link doesn’t work</h1>
        <p className={about}>It may be old, or already used. If your email still needs confirming, there’s a note at the top of your feed where you can get a new link.</p>
        <GoToFeed>Go to your feed</GoToFeed>
      </div>
    );
  }

  return (
    <div>
      <h1 className={title}>Confirm your email</h1>
      <p className={about}>Press the button and you’re done.</p>
      {confirm.error && (
        <p role="alert" className="mt-4 text-sm text-error">
          That didn’t go through. Try again in a minute.
        </p>
      )}
      <Button className="mt-8 h-12 w-full rounded-sm text-base font-semibold" loading={confirm.isPending} onClick={() => confirm.mutate({ token })}>
        Confirm my email
      </Button>
    </div>
  );
}

function GoToFeed({ children }: { children: React.ReactNode }) {
  return (
    <Link
      href="/feed"
      className="mt-8 inline-flex h-12 items-center rounded-sm bg-accent-gold px-6 font-semibold text-text-inverse transition-colors hover:bg-accent-amber"
    >
      {children}
    </Link>
  );
}
