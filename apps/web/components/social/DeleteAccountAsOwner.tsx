"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { trpc } from "@/lib/trpc";
import { useDialog } from "@/lib/use-dialog";

type Person = { userId: string; username: string };

/** "Delete account" on someone else's profile. Only the owner sees it, and the server checks that too. */
export function DeleteAccountAsOwner(person: Person) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex h-9 items-center rounded-sm px-2 text-sm text-text-secondary underline-offset-4 hover:text-text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-gold"
      >
        Delete account
      </button>
      {open && <DeleteDialog {...person} onClose={() => setOpen(false)} />}
    </>
  );
}

function DeleteDialog({ userId, username, onClose }: Person & { onClose: () => void }) {
  const router = useRouter();
  const utils = trpc.useUtils();
  const [typed, setTyped] = useState("");
  const remove = trpc.moderation.deleteAccount.useMutation({
    onSuccess: () => {
      toast.success(`@${username} is deleted.`);
      router.push("/feed");
      void utils.invalidate();
    },
  });
  const busy = remove.isPending || remove.isSuccess;
  const close = () => {
    if (!busy) onClose();
  };
  const panelRef = useDialog(close);
  const matches = typed.trim().replace(/^@/, "").toLowerCase() === username.toLowerCase();

  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center sm:items-center" role="dialog" aria-modal="true" aria-labelledby="delete-title">
      <button type="button" aria-label="Close" tabIndex={-1} onClick={close} className="sheet-backdrop absolute inset-0 cursor-default bg-[rgba(13,12,10,0.8)]" />
      <div
        ref={panelRef}
        tabIndex={-1}
        className="sheet-panel relative max-h-[90dvh] w-full overflow-y-auto border border-border-default bg-bg-surface px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-5 focus:outline-none sm:max-w-[28rem]"
      >
        <h2 id="delete-title" className="break-words font-display text-xl font-bold tracking-[-0.01em] text-text-primary">
          Delete @{username} for good?
        </h2>
        <ul className="mt-3 list-disc space-y-1.5 pl-5 text-[15px] leading-relaxed text-text-secondary">
          <li>Their profile and everything they’ve posted are deleted.</li>
          <li>Other people’s comments on their entries go too, and so do replies to their comments.</li>
          <li>They aren’t told, and they could sign up again. To stop someone posting, report them, then ban them on the Reports page.</li>
          <li>This can’t be undone.</li>
        </ul>
        <form
          className="mt-5"
          onSubmit={(e) => {
            e.preventDefault();
            if (matches && !busy) remove.mutate({ userId, username });
          }}
        >
          <Input
            label={`Type ${username} to confirm`}
            id="delete-username"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            value={typed}
            onChange={(e) => {
              setTyped(e.target.value);
              if (remove.isError) remove.reset();
            }}
            error={
              remove.error
                ? remove.error.data && remove.error.data.code !== "INTERNAL_SERVER_ERROR"
                  ? remove.error.message
                  : "That didn’t work. Try again in a minute."
                : undefined
            }
          />
          <div className="mt-5 flex justify-end gap-2">
            <Button type="button" variant="ghost" className="h-11 rounded-sm" disabled={busy} onClick={close}>
              Cancel
            </Button>
            <Button type="submit" variant="danger" className="h-11 rounded-sm px-5 font-semibold" disabled={!matches} loading={busy}>
              Delete account
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
