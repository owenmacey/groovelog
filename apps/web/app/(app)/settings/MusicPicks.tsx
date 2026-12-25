import Link from "next/link";

/** The way back into the welcome flow, to change the artists and genres someone picked. */
export function MusicPicks() {
  return (
    <section className="space-y-4 rounded-lg border border-border-default bg-bg-surface p-6">
      <h2 className="font-display text-base font-semibold text-text-primary">Your artists and genres</h2>
      <p className="text-sm text-text-secondary">
        Browse uses these, along with your ratings, to suggest albums under For you.
      </p>
      <Link
        href="/welcome?restart"
        className="inline-flex h-10 items-center rounded-sm border border-border-default bg-bg-elevated px-4 text-sm font-semibold text-text-primary transition-colors hover:border-border-strong"
      >
        Change your picks
      </Link>
    </section>
  );
}
