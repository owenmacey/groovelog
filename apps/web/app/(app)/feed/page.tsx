import { Suspense } from "react";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { getDb, userMusicPreferences } from "@groovelog/db";
import { getAuth } from "@groovelog/api/auth";
import { PageShell } from "@/components/layout/PageShell";
import { FeedContent } from "./FeedContent";
import { FeedSkeleton } from "./FeedSkeleton";

export const metadata: Metadata = { title: "Feed" };

/** Accounts made before the welcome flow existed, or that left it halfway, have no saved answer (skipping it saves one). */
async function whereTo(): Promise<string | null> {
  // Outside the try: Next uses an error from this to learn the page can't be built ahead of time.
  const requestHeaders = headers();
  try {
    const session = await getAuth().api.getSession({ headers: requestHeaders });
    if (!session?.user) return "/login?expired=1";
    const answered = await getDb().query.userMusicPreferences.findFirst({
      where: eq(userMusicPreferences.userId, session.user.id),
      columns: { userId: true },
    });
    return answered ? null : "/welcome?returning";
  } catch (err) {
    // Never keep someone from their feed over this.
    console.error("[feed] session or welcome check failed", err);
    return null;
  }
}

export default async function FeedPage() {
  const elsewhere = await whereTo();
  if (elsewhere) redirect(elsewhere);

  return (
    <PageShell maxWidth="md">
      <div className="mx-auto max-w-[34rem] md:max-w-none">
        <Suspense fallback={<FeedSkeleton />}>
          <FeedContent />
        </Suspense>
      </div>
    </PageShell>
  );
}
