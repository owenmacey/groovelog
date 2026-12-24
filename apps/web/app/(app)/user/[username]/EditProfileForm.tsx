"use client";

import { useRef, useState } from "react";
import { Camera } from "lucide-react";
import { toast } from "sonner";
import { displayNameSchema } from "@groovelog/validators";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";

export function EditProfileForm({
  initial,
  onCancel,
  onSave,
  isPending,
}: {
  initial: { displayName: string; bio: string; avatarUrl: string };
  onCancel: () => void;
  onSave: (values: { displayName?: string; bio?: string; avatarUrl?: string }) => void;
  isPending: boolean;
}) {
  const [displayName, setDisplayName] = useState(initial.displayName);
  const [displayNameError, setDisplayNameError] = useState<string | null>(null);
  const [bio, setBio] = useState(initial.bio);
  const [avatarUrl, setAvatarUrl] = useState(initial.avatarUrl);
  const [isUploading, setIsUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/upload/avatar", { method: "POST", body: fd });
      const data = await res.json() as { url?: string; error?: string };
      if (!res.ok) throw new Error(data.error ?? "Upload failed");
      setAvatarUrl(data.url ?? "");
      toast.success("Photo uploaded. Save to use it.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setIsUploading(false);
      e.target.value = "";
    }
  }

  const initial0 = initial.displayName.charAt(0).toUpperCase();

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const trimmed = displayName.trim();
        if (trimmed) {
          const result = displayNameSchema.safeParse(trimmed);
          if (!result.success) {
            setDisplayNameError(result.error.errors[0]?.message ?? "Invalid display name");
            return;
          }
        }
        setDisplayNameError(null);
        onSave({
          displayName: trimmed || undefined,
          bio: bio.trim() || undefined,
          avatarUrl: avatarUrl.trim() || undefined,
        });
      }}
      className="rounded-sm bg-bg-surface border border-border-default p-4 space-y-4"
    >
      <h2 className="font-display text-base font-semibold text-text-primary">
        Edit profile
      </h2>

      {/* ── Avatar upload ────────────────────────────────────────────── */}
      <div className="flex items-center gap-4">
        {avatarUrl ? (
          <img
            src={avatarUrl}
            alt="Avatar preview"
            className="h-16 w-16 rounded-full object-cover border border-border-default flex-shrink-0"
          />
        ) : (
          <div className="h-16 w-16 rounded-full bg-bg-elevated border border-border-default flex items-center justify-center text-xl font-medium text-text-secondary flex-shrink-0">
            {initial0}
          </div>
        )}
        <div className="flex flex-col gap-1.5">
          <input
            ref={fileInputRef}
            type="file"
            accept=".jpg,.jpeg,.png,.webp"
            className="sr-only"
            onChange={handleFileChange}
          />
          <Button
            type="button"
            variant="secondary"
            size="sm"
            loading={isUploading}
            onClick={() => fileInputRef.current?.click()}
          >
            <Camera className="h-3.5 w-3.5" />
            Upload photo
          </Button>
          <p className="text-xs text-text-secondary">JPG, PNG or WebP · max 5 MB</p>
        </div>
      </div>

      <Input
        label="Display name"
        value={displayName}
        onChange={(e) => {
          setDisplayName(e.target.value);
          setDisplayNameError(null);
        }}
        maxLength={100}
        error={displayNameError ?? undefined}
      />
      <div className="flex flex-col gap-1.5">
        <label htmlFor="bio" className="text-sm font-medium text-text-secondary">Bio</label>
        <textarea
          id="bio"
          value={bio}
          onChange={(e) => setBio(e.target.value)}
          placeholder="Tell people about yourself…"
          rows={3}
          maxLength={500}
          className="w-full resize-none rounded-md bg-bg-elevated border border-border-default px-3 py-2 text-sm text-text-primary placeholder:text-text-secondary focus:outline-none focus:ring-1 focus:ring-accent-gold"
        />
      </div>
      <div className="flex items-center justify-end gap-2">
        <Button type="button" variant="ghost" size="sm" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" size="sm" loading={isPending} disabled={isUploading}>
          Save
        </Button>
      </div>
    </form>
  );
}
