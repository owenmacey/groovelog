/** One part of the settings page: its name on the left, the thing itself on the right (stacked on phones). */
export function Section({ title, about, children }: { title: string; about?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="grid gap-x-12 gap-y-5 border-t border-border-default py-8 md:grid-cols-[16rem_minmax(0,1fr)] sm:py-10">
      <div>
        <h2 className="font-display text-xl font-bold tracking-[-0.02em] text-text-primary">{title}</h2>
        {about && <p className="mt-2 max-w-[44ch] text-[15px] leading-relaxed text-text-secondary">{about}</p>}
      </div>
      <div className="min-w-0 max-w-xl">{children}</div>
    </section>
  );
}
