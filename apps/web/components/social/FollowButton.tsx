"use client";

import { useState, useEffect } from "react";
import { Button } from "@/components/ui/Button";
import { trpc } from "@/lib/trpc";
import { toast } from "sonner";

interface FollowButtonProps {
  userId: string;
  username: string;
  isFollowing: boolean;
}

export function FollowButton({
  userId,
  username,
  isFollowing: serverValue,
}: FollowButtonProps) {
  const utils = trpc.useUtils();
  const { data: me } = trpc.auth.me.useQuery();
  const [isFollowing, setIsFollowing] = useState(serverValue);
  const [isHovered, setIsHovered] = useState(false);

  useEffect(() => {
    setIsFollowing(serverValue);
  }, [serverValue]);

  const followMutation = trpc.user.follow.useMutation({
    onMutate: () => {
      const next = !isFollowing;
      setIsFollowing(next);
      utils.user.getProfile.setData({ username }, (old) => {
        if (!old) return old;
        return {
          ...old,
          isFollowing: next,
          stats: { ...old.stats, followerCount: old.stats.followerCount + (next ? 1 : -1) },
        };
      });
    },
    onError: () => {
      setIsFollowing(serverValue);
      utils.user.getProfile.setData({ username }, (old) => {
        if (!old) return old;
        return { ...old, isFollowing: serverValue };
      });
      toast.error("Failed to update follow");
    },
    onSettled: () => {
      void utils.user.getProfile.invalidate({ username });
      void utils.user.getFollowers.invalidate();
      void utils.user.getFollowing.invalidate();
      void utils.user.search.invalidate();
      void utils.user.listActive.invalidate();
      void utils.feed.list.invalidate({ scope: "following" });
    },
  });

  const pending = followMutation.isPending;
  // Nothing to press when logged out, or beside your own name in a list.
  if (!me || me.id === userId) return null;
  const showUnfollow = isFollowing && isHovered && !pending;

  return (
    <Button
      variant={showUnfollow ? "danger" : isFollowing ? "secondary" : "primary"}
      className="h-9 min-w-[6.25rem] shrink-0 rounded-sm px-3 font-semibold"
      loading={pending}
      onClick={() => followMutation.mutate({ userId })}
      // Mouse only: a tap leaves "hover" on, which would turn a fresh follow into a red Unfollow.
      onPointerEnter={(e) => setIsHovered(e.pointerType === "mouse")}
      onPointerLeave={() => setIsHovered(false)}
    >
      {showUnfollow ? "Unfollow" : isFollowing ? "Following" : "Follow"}
    </Button>
  );
}
