export function FeedSkeleton() {
  return (
    <div role="status" aria-label="Loading the feed">
      {[0, 1].map((i) => (
        <div key={i} className="py-8 md:grid md:grid-cols-[17rem_minmax(0,1fr)] md:grid-rows-[auto_auto_1fr] md:gap-x-10 md:py-12">
          <div className="skeleton h-8 w-44 rounded-sm md:col-start-2" />
          <div className="skeleton -mx-4 mt-3.5 aspect-square rounded-none sm:mx-0 md:col-start-1 md:row-span-3 md:row-start-1 md:mt-0" />
          <div className="skeleton mt-4 h-7 w-56 max-w-full rounded-sm md:col-start-2" />
          <div className="skeleton mt-2 h-5 w-32 rounded-sm md:col-start-2" />
        </div>
      ))}
    </div>
  );
}
