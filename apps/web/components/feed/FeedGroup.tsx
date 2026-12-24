import Link from "next/link";
import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "@groovelog/api";
import { HalfStarRating } from "@/components/rating/HalfStarRating";
import { formatRating } from "@/lib/utils";
import { PostHeader } from "./FeedEntry";

type Group = Extract<inferRouterOutputs<AppRouter>["feed"]["list"]["items"][number], { kind: "group" }>;

/** Several albums rated in one sitting, best first. All on show at once, so none has to stand for the rest. */
export function FeedGroup({ group }: { group: Group }) {
  const { user, count, entries, publishedAt } = group;
  const more = count - entries.length;

  return (
    <article className="py-8 md:py-12">
      <PostHeader user={user} publishedAt={publishedAt}>
        logged {count} albums
      </PostHeader>
      <p className="mt-3 text-text-secondary md:hidden">Logged {count} albums</p>

      <ul className="mt-3 grid grid-cols-3 gap-x-2.5 gap-y-5 md:mt-6 md:grid-cols-4 md:gap-x-5 md:gap-y-7">
        {entries.map(({ id, album, overallRating }) => (
          <li key={id} className="min-w-0">
            <Link href={`/entry/${id}`} className="group block">
              <div className="aspect-square bg-bg-elevated">
                {album.coverUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={album.coverUrl} alt="" loading="lazy" className="h-full w-full object-cover" />
                )}
              </div>
              {overallRating !== null && (
                <div className="mt-2.5 flex items-center gap-2 font-semibold text-text-primary md:text-lg">
                  <span aria-hidden>
                    <HalfStarRating value={overallRating} readOnly size="sm" />
                  </span>
                  {/* Three covers across a phone leave room for the stars alone. */}
                  <span className="sr-only md:not-sr-only">
                    <span className="sr-only">Rated </span>
                    {formatRating(overallRating)}
                  </span>
                </div>
              )}
              <p className="mt-1 truncate text-sm font-semibold text-text-primary underline-offset-4 group-hover:underline md:text-[15px]">
                {album.title}
              </p>
              <p className="truncate text-[13px] text-text-secondary md:text-sm">{album.artist.name}</p>
            </Link>
          </li>
        ))}
      </ul>

      {more > 0 && (
        <Link
          href={`/user/${user.username}`}
          className="mt-5 inline-block text-sm text-text-secondary underline-offset-4 hover:text-text-primary hover:underline"
        >
          And {more} more in {user.displayName}’s log
        </Link>
      )}
    </article>
  );
}
