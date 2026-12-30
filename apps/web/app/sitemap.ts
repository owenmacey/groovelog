import type { MetadataRoute } from "next";
import { and, desc, eq, isNull } from "drizzle-orm";
import { getDb, albumEntries, albums, users } from "@groovelog/db";
import { SITE_URL } from "@/lib/site";

/** Rebuilt at most once an hour. Without this it only changed when the site was deployed. */
export const revalidate = 3600;

/** Every page worth finding: published entries, the albums they're about, and the members who wrote them. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  // A sitemap can list 50,000 pages, and each entry can add three.
  const entries = await getDb()
    .select({ id: albumEntries.id, updatedAt: albumEntries.updatedAt, album: albums.spotifyId, username: users.username })
    .from(albumEntries)
    .innerJoin(albums, eq(albums.id, albumEntries.albumId))
    .innerJoin(users, eq(users.id, albumEntries.userId))
    .where(and(eq(albumEntries.status, "published"), isNull(users.bannedAt)))
    .orderBy(desc(albumEntries.updatedAt))
    .limit(15_000);

  // Newest first, so the first time a member or album comes up is its latest change.
  const albumPages = new Map<string, Date>();
  const profiles = new Map<string, Date>();
  for (const e of entries) {
    if (!albumPages.has(e.album)) albumPages.set(e.album, e.updatedAt);
    if (!profiles.has(e.username)) profiles.set(e.username, e.updatedAt);
  }
  const page = (path: string, lastModified?: Date) => ({ url: `${SITE_URL}${path}`, lastModified });

  return [
    page("/"),
    page("/search"),
    page("/register"),
    ...Array.from(profiles).map(([username, at]) => page(`/user/${username}`, at)),
    ...Array.from(albumPages).map(([id, at]) => page(`/album/${id}`, at)),
    ...entries.map((e) => page(`/entry/${e.id}`, e.updatedAt)),
  ];
}
