"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { usernameSchema } from "@groovelog/validators";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { trpc } from "@/lib/trpc";

const COOLDOWN_MS = 90 * 24 * 60 * 60 * 1000;

export function UsernameChangeForm({ username, changedAt }: { username: string; changedAt: string | null }) {
  const router = useRouter();
  const utils = trpc.useUtils();
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);

  const change = trpc.user.changeUsername.useMutation({
    onSuccess: async (data) => {
      setValue("");
      toast.success(`You’re now @${data.username}`);
      await Promise.all([utils.auth.me.invalidate(), utils.user.invalidate(), utils.feed.invalidate(), utils.entry.invalidate()]);
      router.refresh();
    },
    onError: (err) => setError(err.message),
  });

  const unlocks = changedAt ? new Date(new Date(changedAt).getTime() + COOLDOWN_MS) : null;
  if (unlocks && unlocks > new Date()) {
    return (
      <p className="text-text-secondary">
        You’re <span className="font-semibold text-text-primary">@{username}</span>. You can change it again on{" "}
        <span className="font-semibold text-text-primary" suppressHydrationWarning>
          {unlocks.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}
        </span>
        .
      </p>
    );
  }

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        const checked = usernameSchema.safeParse(value.trim());
        if (!checked.success) {
          setError(checked.error.errors[0]?.message ?? "That username can’t be used.");
          return;
        }
        change.mutate({ username: checked.data });
      }}
    >
      <p className="text-text-secondary">
        You’re <span className="font-semibold text-text-primary">@{username}</span>.
      </p>
      <Input
        label="New username"
        value={value}
        onChange={(e) => {
          setValue(e.target.value);
          setError(null);
        }}
        error={error ?? undefined}
        hint="Letters, numbers, . and _ only. You can change it once every 90 days."
        maxLength={30}
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
      />
      <Button type="submit" variant="secondary" className="h-11 rounded-sm px-5 font-semibold" loading={change.isPending} disabled={!value.trim()}>
        Change username
      </Button>
    </form>
  );
}
