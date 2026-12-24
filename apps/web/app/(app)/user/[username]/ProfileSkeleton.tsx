export function ProfileSkeleton() {
  return (
    <div aria-label="Loading profile">
      <div className="flex items-start gap-6">
        <div className="skeleton h-20 w-20 shrink-0 rounded-full sm:h-28 sm:w-28" />
        <div className="flex-1">
          <div className="skeleton h-9 w-56 rounded-sm" />
          <div className="skeleton mt-3 h-4 w-32 rounded-sm" />
          <div className="skeleton mt-5 h-4 w-72 max-w-full rounded-sm" />
        </div>
      </div>
      <LogSkeleton />
    </div>
  );
}

export function LogSkeleton() {
  return (
    <div className="mt-14 space-y-4">
      {Array.from({ length: 4 }, (_, i) => (
        <div key={i} className="flex gap-4">
          <div className="skeleton h-20 w-20 shrink-0 rounded-none" />
          <div className="flex-1 pt-1">
            <div className="skeleton h-5 w-1/2 rounded-sm" />
            <div className="skeleton mt-2 h-4 w-1/3 rounded-sm" />
          </div>
        </div>
      ))}
    </div>
  );
}
