import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { eq } from "drizzle-orm";
import { getDb, users } from "@groovelog/db";
import { getAuth } from "@groovelog/api/auth";
import { PageShell } from "@/components/layout/PageShell";
import { redesignFonts } from "@/lib/fonts";
import { DeleteAccount } from "./DeleteAccount";
import { ProfileForm } from "./ProfileForm";
import { Section } from "./Section";
import { UsernameChangeForm } from "./UsernameChangeForm";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  const session = await getAuth().api.getSession({ headers: headers() });
  if (!session?.user) redirect("/login?expired=1");

  const user = await getDb().query.users.findFirst({
    where: eq(users.id, session.user.id),
    columns: { username: true, usernameChangedAt: true, displayName: true, bio: true, avatarUrl: true, email: true, isAdmin: true },
  });
  if (!user) redirect("/login?expired=1");

  return (
    <div className={`${redesignFonts} landing`}>
      <PageShell maxWidth="md">
        <h1 className="pb-8 pt-2 font-display text-3xl font-bold leading-[1.05] tracking-[-0.03em] sm:pb-10 sm:pt-4 sm:text-5xl">Settings</h1>

        <Section
          title="Profile"
          about={
            <>
              What people see on{" "}
              <Link href={`/user/${user.username}`} className="font-semibold text-text-primary underline decoration-border-strong underline-offset-4 hover:decoration-text-primary">
                your profile
              </Link>
              .
            </>
          }
        >
          <ProfileForm username={user.username} initial={{ displayName: user.displayName, bio: user.bio ?? "", avatarUrl: user.avatarUrl }} />
        </Section>

        <Section title="Username" about="Changing it changes the address of your profile, so old links to it stop working.">
          <UsernameChangeForm username={user.username} changedAt={user.usernameChangedAt?.toISOString() ?? null} />
        </Section>

        <Section title="Artists and genres" about="Browse uses your picks, along with your ratings, to suggest albums under For you.">
          <Link
            href="/welcome?restart"
            className="inline-flex h-11 items-center rounded-sm border border-border-default bg-bg-elevated px-4 text-sm font-semibold text-text-primary transition-colors hover:border-border-strong"
          >
            Change your picks
          </Link>
        </Section>

        <Section title="Email" about="You log in with this. Other members can’t see it.">
          <p className="break-words text-text-primary">{user.email}</p>
        </Section>

        <Section title="Delete your account" about={user.isAdmin ? undefined : "This deletes everything you’ve posted, and can’t be undone."}>
          {user.isAdmin ? (
            <p className="text-text-secondary">This account looks after Reports, so it can’t be deleted here.</p>
          ) : (
            <DeleteAccount username={user.username} />
          )}
        </Section>
      </PageShell>
    </div>
  );
}
