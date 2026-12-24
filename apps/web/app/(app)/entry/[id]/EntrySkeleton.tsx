export function EntrySkeleton() {
  return (
    <div aria-label="Loading entry" className="grid gap-x-14 gap-y-8 md:grid-cols-[17rem_minmax(0,1fr)] lg:grid-cols-[22rem_minmax(0,1fr)]">
      <div className="skeleton aspect-square w-2/5 rounded-none md:w-full" />
      <div>
        <div className="skeleton h-4 w-48 rounded-sm" />
        <div className="skeleton mt-6 h-10 w-3/4 rounded-sm" />
        <div className="skeleton mt-3 h-5 w-1/3 rounded-sm" />
        <div className="skeleton mt-8 h-14 w-64 rounded-sm" />
        <div className="mt-10 space-y-3">
          {Array.from({ length: 8 }, (_, i) => (
            <div key={i} className="skeleton h-8 w-full rounded-sm" />
          ))}
        </div>
      </div>
    </div>
  );
}
