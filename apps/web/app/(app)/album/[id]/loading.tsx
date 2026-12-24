import { PageShell } from "@/components/layout/PageShell";
import { AlbumSkeleton } from "./AlbumSkeleton";

export default function AlbumLoading() {
  return (
    <PageShell maxWidth="lg">
      <AlbumSkeleton />
    </PageShell>
  );
}
