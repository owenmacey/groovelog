export function CoverGridSkeleton() {
  return (
    <div role="status" aria-label="Loading releases" className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 lg:grid-cols-5 lg:gap-x-5">
      {Array.from({ length: 10 }, (_, i) => (
        <div key={i}>
          <div className="skeleton aspect-square rounded-none" />
          <div className="skeleton mt-3 h-4 w-3/4 rounded-sm" />
        </div>
      ))}
    </div>
  );
}

export function ArtistSkeleton() {
  return (
    <div className="pt-9">
      <div className="flex items-end gap-5 md:gap-10">
        <div className="skeleton aspect-square w-32 shrink-0 rounded-none sm:w-52 lg:w-64" />
        <div className="skeleton h-10 w-1/2 rounded-sm sm:h-14" />
      </div>
      <div className="mt-14">
        <CoverGridSkeleton />
      </div>
    </div>
  );
}
