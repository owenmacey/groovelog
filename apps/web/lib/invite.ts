import { and, desc, eq } from "drizzle-orm";
import { getDb, albumEntries, users } from "@groovelog/db";

/** The person behind an invite link, with a few of their real, published ratings. */
export type Inviter = {
  username: string;
  displayName: string;
  avatarUrl: string | null;
  isDayOne: boolean;
  recent: Array<{ entryId: string; title: string; artist: string; coverUrl: string | null; overallRating: number | null }>;
};

export async function getInviter(username: string): Promise<Inviter | null> {
  const db = getDb();
  const user = await db.query.users.findFirst({
    where: eq(users.username, username),
    columns: { id: true, username: true, displayName: true, avatarUrl: true, isDayOne: true },
  });
  if (!user) return null;

  const entries = await db.query.albumEntries.findMany({
    where: and(eq(albumEntries.userId, user.id), eq(albumEntries.status, "published")),
    orderBy: [desc(albumEntries.publishedAt)],
    limit: 4,
    with: { album: { with: { artist: true } } },
  });

  return {
    username: user.username,
    displayName: user.displayName,
    avatarUrl: user.avatarUrl,
    isDayOne: user.isDayOne,
    recent: entries.map((e) => ({
      entryId: e.id,
      title: e.album.title,
      artist: e.album.artist.name,
      coverUrl: e.album.coverUrl,
      overallRating: e.overallRating,
    })),
  };
}
