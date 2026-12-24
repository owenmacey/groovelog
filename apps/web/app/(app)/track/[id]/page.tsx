import type { Metadata } from "next";
import { eq } from "drizzle-orm";
import { getDb, tracks } from "@groovelog/db";
import { TrackContent } from "./TrackContent";

const BASE_URL = process.env["NEXT_PUBLIC_APP_URL"] ?? "http://localhost:3000";

export async function generateMetadata({ params }: { params: { id: string } }): Promise<Metadata> {
  const row = await getDb().query.tracks.findFirst({
    where: eq(tracks.spotifyId, params.id),
    with: { album: { columns: { title: true, coverUrl: true } }, artist: { columns: { name: true } } },
    columns: { title: true },
  });
  if (!row) return { title: "Song" };

  const title = `${row.title} by ${row.artist.name}`;
  const description = `See how members rated ${row.title}, from ${row.album.title}, on Groovelog.`;
  const image = row.album.coverUrl;
  const url = `${BASE_URL}/track/${params.id}`;
  const images = image ? [image] : ["/logo.png"];

  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: { title, description, url, images },
    twitter: { card: "summary", title, description, images },
  };
}

export default function TrackPage({ params }: { params: { id: string } }) {
  return <TrackContent spotifyId={params.id} />;
}
