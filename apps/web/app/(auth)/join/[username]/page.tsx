import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import { UserAvatar } from "@/components/social/UserAvatar";
import { HalfStarRating } from "@/components/rating/HalfStarRating";
import { getInviter } from "@/lib/invite";
import { JoinActions } from "./JoinActions";

export const revalidate = 300;

type Props = { params: { username: string } };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const inviter = await getInviter(params.username).catch(() => null);
  if (!inviter) return { title: "Join Groovelog" };
  const title = `${inviter.displayName} invited you to Groovelog`;
  const latest = inviter.recent[0];
  return {
    title,
    description: `See what ${inviter.displayName} is rating, and start your own log.`,
    // Link previews (Messages, WhatsApp, Discord) show their latest share card when there is one.
    openGraph: latest
      ? { title, images: [{ url: `/api/card/${latest.entryId}`, width: 1080, height: 1350 }] }
      : { title },
  };
}

export default async function JoinPage({ params }: Props) {
  const inviter = await getInviter(params.username).catch(() => null);
  if (!inviter) notFound();

  return (
    <div>
      <UserAvatar user={inviter} size="lg" />
      <h1 className="mt-5 font-display text-[2.5rem] font-bold leading-[1.02] tracking-[-0.03em] text-text-primary [text-wrap:balance]">
        {inviter.displayName} invited you to Groovelog
      </h1>
      <p className="mt-3 text-base leading-relaxed text-text-secondary">
        Rate every album you’ve ever had an opinion about, and every track on it. Join through this link and
        you’ll follow each other.
      </p>

      {inviter.recent.length > 0 && (
        <section className="mt-8" aria-label={`${inviter.displayName}’s latest ratings`}>
          <p className="text-sm font-medium text-text-secondary">Lately in their log</p>
          <ul className="mt-3 grid grid-cols-4 gap-2">
            {inviter.recent.map((e) => (
              <li key={e.entryId}>
                <div className="relative aspect-square overflow-hidden bg-bg-surface">
                  {e.coverUrl && <Image src={e.coverUrl} alt={`${e.title} by ${e.artist}`} fill sizes="96px" className="object-cover" />}
                </div>
                {e.overallRating !== null && (
                  <div className="mt-1.5">
                    <HalfStarRating value={e.overallRating} readOnly size="sm" />
                  </div>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      <JoinActions username={inviter.username} displayName={inviter.displayName} />
    </div>
  );
}
