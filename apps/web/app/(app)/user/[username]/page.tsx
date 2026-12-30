import type { Metadata } from "next";
import { eq } from "drizzle-orm";
import { getDb, users } from "@groovelog/db";
import { UserContent } from "./UserContent";

import { serverData, settle } from "@/lib/server-trpc";
import { SITE_URL as BASE_URL } from "@/lib/site";

export async function generateMetadata({
  params,
}: {
  params: { username: string };
}): Promise<Metadata> {
  const db = getDb();
  const user = await db.query.users.findFirst({
    where: eq(users.username, params.username),
    columns: { displayName: true, bio: true, avatarUrl: true },
  });

  if (!user) return { title: params.username };

  const title = `${user.displayName} (@${params.username})`;
  const description =
    user.bio ?? `${user.displayName}'s music ratings and reviews on Groovelog.`;
  const url = `${BASE_URL}/user/${params.username}`;

  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: {
      title,
      description,
      url,
      images: user.avatarUrl
        ? [{ url: user.avatarUrl, alt: user.displayName }]
        : [{ url: "/logo.png", width: 512, height: 512, alt: "Groovelog" }],
    },
    twitter: {
      card: "summary",
      title,
      description,
      images: user.avatarUrl ? [user.avatarUrl] : ["/logo.png"],
    },
  };
}

export default async function UserPage({
  params,
}: {
  params: { username: string };
}) {
  const { username } = params;
  const { trpc, HydrateClient } = await serverData();
  await settle(
    trpc.user.getProfile.prefetch({ username }),
    trpc.entry.getTopRated.prefetch({ username }),
    trpc.entry.listUserEntries.prefetchInfinite({ username, limit: 20 })
  );
  return (
    <HydrateClient>
      <UserContent username={username} />
    </HydrateClient>
  );
}
