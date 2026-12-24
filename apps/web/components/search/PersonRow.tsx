import Link from "next/link";
import { DayOneBadge } from "@/components/social/DayOneBadge";
import { FollowButton } from "@/components/social/FollowButton";
import { UserAvatar } from "@/components/social/UserAvatar";

export function PersonRow({
  person,
  detail,
}: {
  person: { id: string; username: string; displayName: string; avatarUrl: string | null; isDayOne: boolean; isFollowing: boolean };
  detail?: string;
}) {
  return (
    <li className="flex items-center gap-3 py-3">
      <Link href={`/user/${person.username}`} className="group flex min-w-0 flex-1 items-center gap-3">
        <UserAvatar user={person} size="md" />
        <span className="min-w-0">
          <span className="flex items-center gap-1.5">
            <span className="truncate text-[15px] font-semibold text-text-primary underline-offset-4 group-hover:underline">{person.displayName}</span>
            {person.isDayOne && <DayOneBadge />}
          </span>
          <span className="block truncate text-sm text-text-secondary">
            @{person.username}
            {detail && `, ${detail}`}
          </span>
        </span>
      </Link>
      <FollowButton userId={person.id} username={person.username} isFollowing={person.isFollowing} />
    </li>
  );
}
