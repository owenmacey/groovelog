import type { Metadata } from "next";
import { eq } from "drizzle-orm";
import { getDb, albumEntries } from "@groovelog/db";
import { EntryContent } from "./EntryContent";

import { serverData, settle } from "@/lib/server-trpc";
import { SITE_URL as BASE_URL } from "@/lib/site";

export async function generateMetadata({
  params,
}: {
  params: { id: string };
}): Promise<Metadata> {
  const db = getDb();
  const entry = await db.query.albumEntries.findFirst({
    where: eq(albumEntries.id, params.id),
    with: {
      album: { with: { artist: true }, columns: { title: true, coverUrl: true } },
      user: { columns: { username: true, displayName: true } },
    },
    columns: { status: true, reviewBody: true },
  });

  if (!entry || entry.status !== "published") return { title: "Entry" };

  const title = `${entry.user.displayName}'s ${entry.reviewBody ? "review" : "rating"} of ${entry.album.title}`;
  const description =
    entry.reviewBody?.slice(0, 160) ??
    `${entry.user.displayName} rated ${entry.album.title} by ${entry.album.artist.name} on Groovelog.`;
  const url = `${BASE_URL}/entry/${params.id}`;

  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: {
      title,
      description,
      url,
      images: entry.album.coverUrl
        ? [{ url: entry.album.coverUrl, width: 640, height: 640, alt: entry.album.title }]
        : [{ url: "/logo.png", width: 512, height: 512, alt: "Groovelog" }],
    },
    twitter: {
      card: "summary",
      title,
      description,
      images: entry.album.coverUrl ? [entry.album.coverUrl] : ["/logo.png"],
    },
  };
}

export default async function EntryPage({ params }: { params: { id: string } }) {
  const { trpc, HydrateClient } = await serverData();
  await settle(trpc.entry.getEntry.prefetch({ entryId: params.id }), trpc.comment.list.prefetchInfinite({ entryId: params.id }));
  return (
    <HydrateClient>
      <EntryContent entryId={params.id} />
    </HydrateClient>
  );
}
