"use client";

import { useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { PASSWORD_MIN } from "@groovelog/validators";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { trpc } from "@/lib/trpc";

const title = "font-display text-[2.5rem] font-bold leading-[1.02] tracking-[-0.03em] text-text-primary";

export function ResetPasswordForm() {
  const token = useSearchParams().get("token") ?? "";
  const [password, setPassword] = useState("");
  const reset = trpc.auth.resetPassword.useMutation({
    // ?expired lets them through to the form if this browser still has a cookie from before, which no longer works.
    onSuccess: () => window.location.replace("/login?reset=1&expired=1"),
  });
  const busy = reset.isPending || reset.isSuccess;

  if (!token || reset.error?.data?.code === "BAD_REQUEST") {
    return (
      <div role="alert">
        <h1 className={title}>This link doesn’t work</h1>
        <p className="mt-3 text-base leading-relaxed text-text-secondary">Links last an hour and only work once. Get a new one and use it straight away.</p>
        <Link
          href="/forgot-password"
          className="mt-8 inline-flex h-11 items-center rounded-sm bg-accent-gold px-6 font-semibold text-text-inverse transition-colors hover:bg-accent-amber"
        >
          Send me a new link
        </Link>
      </div>
    );
  }

  return (
    <div>
      <h1 className={title}>Choose a new password</h1>
      <p className="mt-3 text-base leading-relaxed text-text-secondary">You’ll be logged out everywhere else.</p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!busy) reset.mutate({ token, password });
        }}
        className="mt-8 space-y-4"
      >
        <Input
          label="New password"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoComplete="new-password"
          minLength={PASSWORD_MIN}
          maxLength={200}
          hint={`At least ${PASSWORD_MIN} characters`}
          required
        />
        {reset.error && (
          <p role="alert" className="text-sm text-error">
            That didn’t save. Try again in a minute.
          </p>
        )}
        <Button type="submit" className="w-full" size="lg" loading={busy}>
          Save new password
        </Button>
      </form>
    </div>
  );
}
