import type { Metadata } from "next";
import { eq } from "drizzle-orm";
import { getDb, artists } from "@groovelog/db";
import { ArtistContent } from "./ArtistContent";

const BASE_URL = process.env["NEXT_PUBLIC_APP_URL"] ?? "http://localhost:3000";

export async function generateMetadata({ params }: { params: { id: string } }): Promise<Metadata> {
  const row = await getDb().query.artists.findFirst({
    where: eq(artists.spotifyId, params.id),
    columns: { name: true, imageUrl: true },
  });
  if (!row) return { title: "Artist" };

  const title = row.name;
  const description = `Albums by ${row.name}, and how members rated them on Groovelog.`;
  const image = row.imageUrl;
  const url = `${BASE_URL}/artist/${params.id}`;
  const images = image ? [image] : ["/logo.png"];

  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: { title, description, url, images },
    twitter: { card: "summary", title, description, images },
  };
}

export default function ArtistPage({ params }: { params: { id: string } }) {
  return <ArtistContent spotifyId={params.id} />;
}
