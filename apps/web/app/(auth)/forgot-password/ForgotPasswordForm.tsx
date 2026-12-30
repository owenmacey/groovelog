"use client";

import { useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { trpc } from "@/lib/trpc";

const title = "font-display text-[2.5rem] font-bold leading-[1.02] tracking-[-0.03em] text-text-primary";
const link = "font-semibold text-accent-gold underline-offset-4 hover:text-accent-amber hover:underline";

export function ForgotPasswordForm() {
  const [email, setEmail] = useState("");
  const request = trpc.auth.requestPasswordReset.useMutation();

  if (request.isSuccess) {
    return (
      <div role="status">
        <h1 className={title}>Check your email</h1>
        <p className="mt-3 break-words text-base leading-relaxed text-text-secondary">
          If there’s an account for <span className="font-semibold text-text-primary">{email.trim()}</span>, we’ve sent it a link to choose a new password. It works for an
          hour.
        </p>
        <p className="mt-4 text-base leading-relaxed text-text-secondary">Nothing after a few minutes? Look in your junk or spam folder, or check you typed the right address.</p>
        <p className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm">
          <button type="button" onClick={() => request.reset()} className={link}>
            Try another address
          </button>
          <Link href="/login" className={link}>
            Back to log in
          </Link>
        </p>
      </div>
    );
  }

  const error = request.error && (request.error.data && request.error.data.code !== "INTERNAL_SERVER_ERROR" ? request.error.message : "Something went wrong on our end. Try again in a minute.");

  return (
    <div>
      <h1 className={title}>Forgot your password?</h1>
      <p className="mt-3 text-base leading-relaxed text-text-secondary">Type the email you signed up with and we’ll send you a link to choose a new one.</p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!request.isPending) request.mutate({ email });
        }}
        className="mt-8 space-y-4"
      >
        <Input label="Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" autoComplete="email" required />
        {error && (
          <p role="alert" className="text-sm text-error">
            {error}
          </p>
        )}
        <Button type="submit" className="w-full" size="lg" loading={request.isPending}>
          Send me a link
        </Button>
      </form>
      <p className="mt-8 text-sm text-text-secondary">
        Remembered it?{" "}
        <Link href="/login" className={link}>
          Log in
        </Link>
      </p>
    </div>
  );
}
