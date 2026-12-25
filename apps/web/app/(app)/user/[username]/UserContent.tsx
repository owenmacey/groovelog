"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { PageShell } from "@/components/layout/PageShell";
import { hasShape } from "@/components/entry/TrackBars";
import { LogTimeline } from "@/components/profile/LogTimeline";
import { RatingSpread } from "@/components/profile/RatingSpread";
import { TopAlbums, TopTracks } from "@/components/profile/TopRated";
import { DayOneBadge } from "@/components/social/DayOneBadge";
import { FollowButton } from "@/components/social/FollowButton";
import { UserAvatar } from "@/components/social/UserAvatar";
import { UserListModal } from "@/components/social/UserListModal";
import { Button } from "@/components/ui/Button";
import { trpc } from "@/lib/trpc";
import { formatCount, formatRating } from "@/lib/utils";
import { MusicPicks } from "@/app/(app)/settings/MusicPicks";
import { UsernameChangeForm } from "@/app/(app)/settings/UsernameChangeForm";
import { EditProfileForm } from "./EditProfileForm";
import { LogSkeleton, ProfileSkeleton } from "./ProfileSkeleton";

export function UserContent({ username }: { username: string }) {
  const router = useRouter();
  const utils = trpc.useUtils();
  const { data: me } = trpc.auth.me.useQuery();
  const [isEditing, setIsEditing] = useState(false);
  const [modal, setModal] = useState<"followers" | "following" | null>(null);

  const { data, isLoading, error } = trpc.user.getProfile.useQuery({ username });
  const { data: top } = trpc.entry.getTopRated.useQuery({ username }, { enabled: !!data });
  const log = trpc.entry.listUserEntries.useInfiniteQuery(
    { username, limit: 20 },
    { enabled: !!data, getNextPageParam: (page) => page.nextCursor }
  );

  const updateMutation = trpc.user.updateProfile.useMutation({
    onSuccess: () => {
      setIsEditing(false);
      void utils.user.getProfile.invalidate({ username });
      void utils.auth.me.invalidate();
      toast.success("Profile updated");
    },
    onError: (err) => toast.error(err.message),
  });

  if (isLoading) {
    return (
      <PageShell maxWidth="lg">
        <ProfileSkeleton />
      </PageShell>
    );
  }

  if (error || !data) {
    const missing = !error || error.data?.code === "NOT_FOUND";
    return (
      <PageShell maxWidth="lg">
        <div className="py-20">
          <h1 className="font-display text-3xl font-bold tracking-[-0.02em]">
            {missing ? "No one here by that name." : "Couldn’t load this profile."}
          </h1>
          <p className="mt-3 text-text-secondary">
            {missing ? "They may have changed their username, or the link is wrong." : "Something went wrong on our side. Try again in a minute."}
          </p>
        </div>
      </PageShell>
    );
  }

  const { user, stats, isFollowing, isOwnProfile } = data;
  const entries = log.data?.pages.flatMap((p) => p.items) ?? [];
  const joined = new Date(user.createdAt).toLocaleDateString("en-GB", { month: "long", year: "numeric" });
  const linkish = "underline-offset-4 hover:text-text-primary hover:underline";
  const figure = "font-semibold text-text-primary";

  return (
    <PageShell maxWidth="lg">
      <div className="pb-16 sm:pt-4">
        <header className="flex items-start gap-4 sm:gap-7">
          <UserAvatar user={user} size="xl" className="sm:h-28 sm:w-28 sm:text-4xl" />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
              <div className="min-w-0">
                <h1 className="break-words font-display text-3xl font-extrabold leading-[1.08] tracking-[-0.02em] sm:text-5xl">
                  {user.displayName}
                  {user.isDayOne && (
                    <span className="ml-2.5 inline-block align-middle">
                      <DayOneBadge size="md" />
                    </span>
                  )}
                </h1>
                <p className="mt-1.5 text-sm text-text-secondary">
                  @{user.username} · Joined {joined}
                </p>
              </div>
              {isOwnProfile ? (
                <Button variant="secondary" className="rounded-sm" onClick={() => setIsEditing((v) => !v)}>
                  {isEditing ? "Cancel" : "Edit profile"}
                </Button>
              ) : me ? (
                <FollowButton userId={user.id} username={user.username} isFollowing={isFollowing} />
              ) : null}
            </div>

            {user.bio && <p className="mt-4 max-w-[62ch] whitespace-pre-line break-words text-text-primary">{user.bio}</p>}

            <div className="mt-4 flex flex-wrap gap-x-5 gap-y-1 text-[15px] text-text-secondary">
              <span>
                <span className={figure}>{formatCount(stats.entryCount)}</span> {stats.entryCount === 1 ? "album" : "albums"}
              </span>
              <span>
                <span className={figure}>{formatCount(stats.tracksRated)}</span> {stats.tracksRated === 1 ? "track" : "tracks"} rated
              </span>
              <button type="button" onClick={() => setModal("followers")} className={linkish}>
                <span className={figure}>{formatCount(stats.followerCount)}</span> {stats.followerCount === 1 ? "follower" : "followers"}
              </button>
              <button type="button" onClick={() => setModal("following")} className={linkish}>
                <span className={figure}>{formatCount(stats.followingCount)}</span> following
              </button>
            </div>
          </div>
        </header>

        {isEditing && isOwnProfile && (
          <div className="mt-8 max-w-2xl space-y-4">
            <EditProfileForm
              initial={{ displayName: user.displayName, bio: user.bio ?? "", avatarUrl: user.avatarUrl ?? "" }}
              onCancel={() => setIsEditing(false)}
              onSave={(values) => updateMutation.mutate(values)}
              isPending={updateMutation.isPending}
            />
            <MusicPicks />
            <UsernameChangeForm
              currentUsername={user.username}
              usernameChangedAt={me?.usernameChangedAt?.toISOString() ?? null}
              onSuccess={(newUsername) => {
                setIsEditing(false);
                router.push(`/user/${newUsername}`);
              }}
            />
          </div>
        )}

        {/* One thing at a time: the covers, then the detail, then the log. */}
        {top && (
          <>
            <div className="mt-14 empty:hidden sm:mt-16">
              <TopAlbums topAlbums={top.topAlbums} />
            </div>
            <div className="mt-14 grid gap-x-16 gap-y-12 empty:hidden sm:mt-20 md:grid-cols-2">
              <TopTracks topTracks={top.topTracks} spread={top.spread} />
              <RatingSpread
                spread={top.spread}
                heading={isOwnProfile ? "How you rate tracks" : `How ${user.displayName} rates tracks`}
                albumAverage={stats.avgRating === null ? null : formatRating(Number(stats.avgRating))}
              />
            </div>
          </>
        )}

        <section className="mt-14 sm:mt-20">
          <div className="mb-4 flex items-end justify-between gap-6">
            <h2 className="min-w-0 break-words font-display text-2xl font-bold tracking-[-0.02em]">
              {isOwnProfile ? "Your log" : `${user.displayName}’s log`}
            </h2>
            {/* Sits over the column of small graphs, which only shows from this width up. */}
            {entries.some((e) => hasShape(e.tracks)) && (
              <p className="hidden w-40 shrink-0 text-xs font-medium text-text-secondary sm:block">Rating for each track</p>
            )}
          </div>
          {log.isLoading ? (
            <LogSkeleton />
          ) : log.error ? (
            <p className="text-text-secondary">
              Couldn’t load the log.{" "}
              <button type="button" onClick={() => void log.refetch()} className="font-semibold text-text-primary underline underline-offset-4">
                Try again
              </button>
            </p>
          ) : entries.length === 0 ? (
            <div className="border-t border-border-default pt-6">
              <p className="text-text-secondary">
                {isOwnProfile ? "Nothing here yet. Albums you rate show up here, newest first." : `${user.displayName} hasn’t logged an album yet.`}
              </p>
              {isOwnProfile && (
                <Link
                  href="/search"
                  className="mt-5 inline-flex h-11 items-center rounded-sm bg-accent-gold px-5 font-semibold text-text-inverse transition-colors hover:bg-accent-amber"
                >
                  Find an album to log
                </Link>
              )}
            </div>
          ) : (
            <>
              <LogTimeline entries={entries} />
              {log.hasNextPage && (
                <Button variant="secondary" size="lg" className="mt-8 w-full rounded-sm" loading={log.isFetchingNextPage} onClick={() => void log.fetchNextPage()}>
                  Show older entries
                </Button>
              )}
            </>
          )}
        </section>
      </div>

      {modal && (
        <UserListModal userId={user.id} mode={modal} isOpen={true} onClose={() => setModal(null)} viewerUserId={me?.id} />
      )}
    </PageShell>
  );
}
