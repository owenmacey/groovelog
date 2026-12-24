import { WallSkeleton } from "./AlbumWall";

export function SearchSkeleton() {
  return (
    <main role="status" aria-label="Loading albums">
      <div className="mx-auto max-w-7xl px-4 pb-6 pt-8 sm:px-6 sm:pt-12">
        <div className="skeleton h-10 w-3/4 max-w-lg rounded-sm sm:h-12" />
        <div className="skeleton mt-6 h-14 w-full rounded-sm" />
        <div className="skeleton mt-6 h-9 w-full rounded-sm" />
      </div>
      <WallSkeleton />
    </main>
  );
}
