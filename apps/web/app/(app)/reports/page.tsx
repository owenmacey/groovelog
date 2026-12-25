import type { Metadata } from "next";
import { eq } from "drizzle-orm";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { getAuth } from "@groovelog/api/auth";
import { getDb, users } from "@groovelog/db";
import { PageShell } from "@/components/layout/PageShell";
import { redesignFonts } from "@/lib/fonts";
import { ReportsContent } from "./ReportsContent";

export const metadata: Metadata = { title: "Reports", robots: { index: false } };

/** The owner's page for reported comments and bans. Anyone else gets "not found". */
export default async function ReportsPage() {
  const session = await getAuth().api.getSession({ headers: headers() });
  const user = session && (await getDb().query.users.findFirst({ where: eq(users.id, session.user.id), columns: { isAdmin: true } }));
  if (!user?.isAdmin) notFound();

  return (
    <div className={`${redesignFonts} landing`}>
      <PageShell maxWidth="md">
        <ReportsContent />
      </PageShell>
    </div>
  );
}
