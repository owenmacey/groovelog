"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { signInWithEmail } from "@/lib/sign-in";
import { Turnstile } from "@/components/auth/Turnstile";
import type { TurnstileHandle } from "@/components/auth/Turnstile";

const USERNAME_REGEX = /^[a-zA-Z0-9._]+$/;

function validateUsername(value: string): string | null {
  if (value.length < 3) return "Usernames need at least 3 characters.";
  if (value.length > 30) return "Usernames can be 30 characters at most.";
  if (!USERNAME_REGEX.test(value)) return "Use letters, numbers, underscores and full stops only. No spaces.";
  return null;
}

export function RegisterForm() {
  // Arrived through someone's invite link (/join/<username>).
  const invite = useSearchParams().get("invite")?.trim() || null;
  const inviteValid = invite !== null && USERNAME_REGEX.test(invite) && invite.length <= 30;
  const [email, setEmail] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [usernameTouched, setUsernameTouched] = useState(false);
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const turnstile = useRef<TurnstileHandle>(null);

  const registerMutation = trpc.auth.register.useMutation({
    onSuccess: async () => {
      // The account exists now; log straight in rather than making people do it by hand.
      setIsSigningIn(true);
      const result = await signInWithEmail(email, password);
      if (result.ok) {
        // New accounts go through the first-run flow: preferences, then a wall to log a first album from.
        window.location.assign("/welcome");
      } else {
        window.location.assign("/login?registered=1");
      }
    },
    onError: (err) => {
      // A robot-check token works once, so any failed attempt needs a fresh one.
      turnstile.current?.reset();
      const msg = err.message;
      if (msg.includes("Username")) {
        setFieldErrors((prev) => ({ ...prev, username: msg }));
      } else if (msg.includes("email")) {
        setFieldErrors((prev) => ({ ...prev, email: msg }));
      } else if (err.data?.code === "INTERNAL_SERVER_ERROR") {
        setFormError("Something went wrong on our end. Your account wasn’t created. Try again in a minute.");
      } else {
        setFormError(msg);
      }
    },
  });

  function handleUsernameChange(value: string) {
    setUsername(value);
    if (usernameTouched) {
      const err = validateUsername(value);
      setFieldErrors((prev) => ({ ...prev, username: err ?? "" }));
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setUsernameTouched(true);
    const usernameErr = validateUsername(username);
    if (usernameErr) {
      setFieldErrors((prev) => ({ ...prev, username: usernameErr }));
      return;
    }
    if (password.length < 8) {
      setFieldErrors((prev) => ({ ...prev, password: "Passwords need at least 8 characters." }));
      return;
    }
    if (!turnstileToken || !acceptTerms) {
      setFieldErrors((prev) => ({
        ...prev,
        robot: turnstileToken ? "" : "Confirm you’re not a robot.",
        terms: acceptTerms ? "" : "You need to agree to these to make an account.",
      }));
      return;
    }
    setFieldErrors({});
    setFormError(null);
    registerMutation.mutate({
      email,
      username,
      password,
      invitedBy: inviteValid ? invite! : undefined,
      acceptTerms: true,
      turnstileToken,
    });
  }

  const isPending = registerMutation.isPending || isSigningIn;

  return (
    <div>
      <h1 className="font-display text-[2.5rem] font-bold leading-[1.02] tracking-[-0.03em] text-text-primary">
        Start your log
      </h1>
      <p className="mt-3 text-base leading-relaxed text-text-secondary">
        Three fields, then you’re in. Your username is the address of your profile.
      </p>
      {inviteValid && (
        <p className="mt-4 border-l-2 border-accent-gold pl-3 text-sm leading-relaxed text-text-secondary">
          You’re joining through <span className="font-semibold text-text-primary">@{invite}</span>’s invite.
          You’ll follow each other.
        </p>
      )}

      <form onSubmit={handleSubmit} className="mt-8 space-y-4">
        <Input
          label="Email"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@example.com"
          autoComplete="email"
          required
          error={fieldErrors["email"] || undefined}
        />
        <Input
          label="Username"
          type="text"
          value={username}
          onChange={(e) => handleUsernameChange(e.target.value)}
          onBlur={() => {
            if (!username) return;
            setUsernameTouched(true);
            const err = validateUsername(username);
            if (err) setFieldErrors((prev) => ({ ...prev, username: err }));
          }}
          placeholder="yourhandle"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          required
          hint={username && !fieldErrors["username"] ? `Your profile will be /user/${username}` : "3 to 30 characters"}
          error={fieldErrors["username"] || undefined}
        />
        <Input
          label="Password"
          type="password"
          value={password}
          onChange={(e) => {
            setPassword(e.target.value);
            if (fieldErrors["password"]) setFieldErrors((prev) => ({ ...prev, password: "" }));
          }}
          autoComplete="new-password"
          required
          hint="At least 8 characters"
          error={fieldErrors["password"] || undefined}
        />

        <div className="pt-1">
          <Turnstile
            ref={turnstile}
            onToken={(t) => {
              setTurnstileToken(t);
              if (t) setFieldErrors((prev) => ({ ...prev, robot: "" }));
            }}
          />
          {fieldErrors["robot"] && <p className="mt-1.5 text-sm text-error">{fieldErrors["robot"]}</p>}
        </div>

        <div>
          <label className="flex cursor-pointer items-start gap-3 text-sm leading-relaxed text-text-secondary">
            <input
              type="checkbox"
              checked={acceptTerms}
              onChange={(e) => {
                setAcceptTerms(e.target.checked);
                if (e.target.checked) setFieldErrors((prev) => ({ ...prev, terms: "" }));
              }}
              aria-invalid={Boolean(fieldErrors["terms"])}
              aria-describedby={fieldErrors["terms"] ? "terms-error" : undefined}
              className="mt-0.5 h-5 w-5 shrink-0 cursor-pointer accent-[#D6A040]"
            />
            <span>
              I agree to the{" "}
              <a href="/terms" target="_blank" rel="noopener" className="font-semibold text-text-primary underline underline-offset-4 decoration-border-strong hover:decoration-text-primary">
                Terms of Service
              </a>{" "}
              and{" "}
              <a href="/privacy" target="_blank" rel="noopener" className="font-semibold text-text-primary underline underline-offset-4 decoration-border-strong hover:decoration-text-primary">
                Privacy Policy
              </a>
              .
            </span>
          </label>
          {fieldErrors["terms"] && (
            <p id="terms-error" className="mt-1.5 pl-8 text-sm text-error">
              {fieldErrors["terms"]}
            </p>
          )}
        </div>

        {formError && (
          <p role="alert" className="text-sm text-error">
            {formError}
          </p>
        )}

        <Button type="submit" className="w-full" size="lg" loading={isPending}>
          {isSigningIn ? "Logging you in" : "Create account"}
        </Button>
      </form>

      <p className="mt-8 text-sm text-text-secondary">
        Already keeping one?{" "}
        <Link
          href="/login"
          className="font-semibold text-accent-gold underline-offset-4 hover:text-accent-amber hover:underline"
        >
          Log in
        </Link>
      </p>
    </div>
  );
}
