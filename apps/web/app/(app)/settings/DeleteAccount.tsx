"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { trpc } from "@/lib/trpc";

/** Deletes the account for good. Takes a second step and the password, because nothing can bring it back. */
export function DeleteAccount({ username }: { username: string }) {
  const [asking, setAsking] = useState(false);
  const [password, setPassword] = useState("");
  const remove = trpc.auth.deleteAccount.useMutation({
    // A full page load, so nothing on screen still belongs to the old account.
    onSuccess: () => window.location.assign("/login?deleted=1"),
  });
  const busy = remove.isPending || remove.isSuccess;

  if (!asking) {
    return (
      <Button variant="secondary" className="h-11 rounded-sm font-semibold" onClick={() => setAsking(true)}>
        Delete my account
      </Button>
    );
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (password && !busy) remove.mutate({ password });
      }}
      className="rounded-sm border border-border-strong bg-bg-surface p-5"
    >
      <p className="text-lg font-semibold text-text-primary">Delete @{username} for good?</p>
      <ul className="mt-3 list-disc space-y-1.5 pl-5 text-[15px] leading-relaxed text-text-secondary">
        <li>Your profile, log, drafts, Listen later list, ratings, reviews, comments, likes and follows are deleted.</li>
        <li>Other people’s comments on your entries go too, and so do replies to your comments.</li>
        <li>Your username becomes free for anyone to take.</li>
        <li>We can’t undo this or get anything back for you.</li>
      </ul>
      {/* Lets password managers fill in the right password. */}
      <input type="text" name="username" autoComplete="username" defaultValue={username} readOnly hidden />
      <div className="mt-5">
        <Input
          label="Your password"
          id="delete-password"
          type="password"
          autoFocus
          autoComplete="current-password"
          value={password}
          onChange={(e) => {
            setPassword(e.target.value);
            if (remove.isError) remove.reset();
          }}
          error={remove.error?.message}
        />
      </div>
      <div className="mt-5 flex flex-wrap gap-3">
        <Button type="submit" variant="danger" className="h-11 rounded-sm px-5 font-semibold" loading={busy} disabled={!password}>
          Delete everything
        </Button>
        <Button
          type="button"
          variant="secondary"
          className="h-11 rounded-sm px-5 font-semibold"
          disabled={busy}
          onClick={() => {
            setAsking(false);
            setPassword("");
            remove.reset();
          }}
        >
          Keep my account
        </Button>
      </div>
    </form>
  );
}
