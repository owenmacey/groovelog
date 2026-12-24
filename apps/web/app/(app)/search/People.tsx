import Link from "next/link";
import { PersonRow } from "@/components/search/PersonRow";
import { trpc } from "@/lib/trpc";

/** Before a name is typed: members who have logged something lately. */
export function People() {
  const { data, isLoading } = trpc.user.listActive.useQuery();

  return (
    <div className="mx-auto max-w-7xl px-4 pt-4 sm:px-6">
      <div className="max-w-3xl">
        {isLoading ? (
          <div role="status" aria-label="Loading members" className="skeleton h-64 w-full rounded-sm" />
        ) : data && data.length > 0 ? (
          <section>
            <h2 className="mb-4 font-display text-2xl font-bold tracking-[-0.02em]">Logging lately</h2>
            <ul className="divide-y divide-border-default border-y border-border-default">
              {data.map((p) => (
                <PersonRow key={p.id} person={p} detail={`${p.albumCount} ${p.albumCount === 1 ? "album" : "albums"} logged`} />
              ))}
            </ul>
          </section>
        ) : null}
        <p className="mt-8 text-text-secondary">
          Know someone who’d like this?{" "}
          <Link href="/invite" className="font-semibold text-text-primary underline decoration-border-strong underline-offset-4 hover:decoration-text-primary">
            Invite them
          </Link>
        </p>
      </div>
    </div>
  );
}
