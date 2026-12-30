export function FeedSkeleton() {
  return (
    <div role="status" aria-label="Loading the feed">
      {[0, 1].map((i) => (
        <div key={i} className="pb-7 pt-4">
          <div className="flex items-center gap-3">
            <div className="skeleton h-10 w-10 rounded-full" />
            <div className="skeleton h-5 w-32 rounded-sm" />
          </div>
          <div className="skeleton -mx-4 mt-3 aspect-square rounded-none sm:mx-0" />
          <div className="skeleton mt-5 h-7 w-56 max-w-full rounded-sm" />
          <div className="skeleton mt-2 h-5 w-32 rounded-sm" />
        </div>
      ))}
    </div>
  );
}
