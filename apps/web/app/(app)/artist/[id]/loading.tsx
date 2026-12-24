import { PageShell } from "@/components/layout/PageShell";
import { ArtistSkeleton } from "./ArtistSkeleton";

export default function ArtistLoading() {
  return (
    <PageShell maxWidth="lg">
      <ArtistSkeleton />
    </PageShell>
  );
}
