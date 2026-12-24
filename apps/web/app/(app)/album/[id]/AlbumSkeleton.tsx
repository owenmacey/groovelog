/** Same grid as AlbumContent, so nothing jumps when the album arrives. */
export function AlbumSkeleton() {
  return (
    <div
      role="status"
      aria-label="Loading album"
      className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-x-5 pt-9 md:grid-cols-[17rem_minmax(0,1fr)] md:gap-x-14 lg:grid-cols-[24rem_minmax(0,1fr)]"
    >
      <div className="skeleton aspect-square rounded-none md:row-span-2" />
      <div className="self-end md:self-start">
        <div className="skeleton h-8 w-4/5 rounded-sm sm:h-12" />
        <div className="skeleton mt-3 h-5 w-1/2 rounded-sm" />
      </div>
      <div className="col-span-2 mt-8 md:col-span-1 md:col-start-2">
        <div className="skeleton h-14 w-56 rounded-sm" />
        <div className="skeleton mt-6 h-12 w-44 rounded-sm" />
        <div className="mt-12 space-y-3">
          {Array.from({ length: 8 }, (_, i) => (
            <div key={i} className="skeleton h-8 w-full rounded-sm" />
          ))}
        </div>
      </div>
    </div>
  );
}
