"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { displayNameSchema } from "@groovelog/validators";
import { UserAvatar } from "@/components/social/UserAvatar";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { trpc } from "@/lib/trpc";

type Profile = { displayName: string; bio: string; avatarUrl: string | null };

export function ProfileForm({ username, initial }: { username: string; initial: Profile }) {
  const router = useRouter();
  const utils = trpc.useUtils();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [saved, setSaved] = useState(initial);
  const [displayName, setDisplayName] = useState(initial.displayName);
  const [nameError, setNameError] = useState<string | null>(null);
  const [bio, setBio] = useState(initial.bio);
  const [avatarUrl, setAvatarUrl] = useState(initial.avatarUrl);
  const [isUploading, setIsUploading] = useState(false);

  const update = trpc.user.updateProfile.useMutation({
    onError: (err) => toast.error(err.message),
  });
  const changed = displayName.trim() !== saved.displayName || bio.trim() !== saved.bio || avatarUrl !== saved.avatarUrl;

  async function upload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/upload/avatar", { method: "POST", body: fd });
      const data = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
      if (!res.ok || !data.url) throw new Error(data.error ?? "The photo didn’t upload. Try again in a minute.");
      setAvatarUrl(data.url);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "The photo didn’t upload. Try again in a minute.");
    } finally {
      setIsUploading(false);
      e.target.value = "";
    }
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const next: Profile = { displayName: displayName.trim(), bio: bio.trim(), avatarUrl };
    const name = displayNameSchema.safeParse(next.displayName);
    // Only when it's new: a name from before these rules shouldn't stop someone changing their bio.
    if (next.displayName !== saved.displayName && !name.success) {
      setNameError(name.error.errors[0]?.message ?? "That name can’t be used.");
      return;
    }
    try {
      await update.mutateAsync({
        ...(next.displayName !== saved.displayName && { displayName: next.displayName }),
        ...(next.bio !== saved.bio && { bio: next.bio }),
        ...(next.avatarUrl !== saved.avatarUrl && { avatarUrl: next.avatarUrl }),
      });
    } catch {
      return; // onError has said why.
    }
    setSaved(next);
    setDisplayName(next.displayName);
    setBio(next.bio);
    toast.success("Profile saved");
    void utils.auth.me.invalidate();
    void utils.user.getProfile.invalidate();
    router.refresh();
  }

  return (
    <form onSubmit={save} className="space-y-5">
      <div className="flex items-center gap-5">
        <UserAvatar user={{ username, displayName: displayName.trim() || username, avatarUrl }} size="xl" />
        <div>
          <input ref={fileInputRef} type="file" accept=".jpg,.jpeg,.png,.webp" aria-label="Choose a photo" tabIndex={-1} className="sr-only" onChange={upload} />
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <Button type="button" variant="secondary" className="h-10 rounded-sm font-semibold" loading={isUploading} onClick={() => fileInputRef.current?.click()}>
              {avatarUrl ? "Change photo" : "Add a photo"}
            </Button>
            {avatarUrl && (
              <button
                type="button"
                onClick={() => setAvatarUrl(null)}
                disabled={isUploading}
                className="h-10 rounded-sm text-sm font-medium text-text-secondary underline-offset-4 hover:text-text-primary hover:underline"
              >
                Remove
              </button>
            )}
          </div>
          <p className="mt-2 text-sm text-text-secondary">JPG, PNG or WebP, up to 5 MB.</p>
        </div>
      </div>

      <Input
        label="Display name"
        value={displayName}
        onChange={(e) => {
          setDisplayName(e.target.value);
          setNameError(null);
        }}
        maxLength={100}
        autoComplete="off"
        error={nameError ?? undefined}
        hint="Letters, numbers, . and _ only."
      />
      <div className="flex flex-col gap-1.5">
        <label htmlFor="bio" className="text-sm font-medium text-text-secondary">
          Bio
        </label>
        <textarea
          id="bio"
          value={bio}
          onChange={(e) => setBio(e.target.value)}
          rows={4}
          maxLength={500}
          className="w-full resize-y rounded-sm border border-border-default bg-bg-elevated px-3 py-2.5 text-[16px] leading-relaxed text-text-primary transition-colors hover:border-border-strong focus:border-border-accent focus:outline-none focus:ring-2 focus:ring-accent-gold sm:text-[15px]"
        />
      </div>
      <Button type="submit" className="h-11 rounded-sm px-6 font-semibold" loading={update.isPending} disabled={!changed || isUploading}>
        Save profile
      </Button>
    </form>
  );
}
