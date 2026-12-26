"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { safeRedirect } from "@/lib/redirect";
import { signInWithEmail } from "@/lib/sign-in";

export function LoginForm() {
  const searchParams = useSearchParams();
  const intro = searchParams.has("registered")
    ? "Your account is ready. Log in with the email and password you just chose."
    : searchParams.has("reset")
      ? "Your password is changed. Log in with the new one."
      : searchParams.has("deleted")
        ? "Your account has been deleted. It can take up to 10 minutes to disappear from every page."
        : searchParams.has("expired")
          ? "You’ve been logged out. Log in to carry on."
          : "Pick up your log where you left it.";
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    setIsLoading(true);

    const result = await signInWithEmail(email, password);
    if (!result.ok) {
      setFormError(result.message);
      setIsLoading(false);
      return;
    }

    // A full page load, so every page and the navbar see the new session straight away.
    window.location.assign(safeRedirect(searchParams.get("from")));
  }

  return (
    <div>
      <h1 className="font-display text-[2.5rem] font-bold leading-[1.02] tracking-[-0.03em] text-text-primary">
        Log in
      </h1>
      <p className="mt-3 text-base leading-relaxed text-text-secondary">
        {intro}
      </p>

      <form onSubmit={handleSubmit} className="mt-8 space-y-4">
        <Input
          label="Email"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@example.com"
          autoComplete="email"
          required
        />
        <Input
          label="Password"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoComplete="current-password"
          required
        />

        <p className="text-sm">
          <Link
            href="/forgot-password"
            className="font-medium text-text-secondary underline-offset-4 hover:text-text-primary hover:underline"
          >
            Forgot your password?
          </Link>
        </p>

        {formError && (
          <p role="alert" className="text-sm text-error">
            {formError}
          </p>
        )}

        <Button type="submit" className="w-full" size="lg" loading={isLoading}>
          Log in
        </Button>
      </form>

      <p className="mt-8 text-sm text-text-secondary">
        New here?{" "}
        <Link
          href="/register"
          className="font-semibold text-accent-gold underline-offset-4 hover:text-accent-amber hover:underline"
        >
          Start your log
        </Link>
      </p>
    </div>
  );
}
