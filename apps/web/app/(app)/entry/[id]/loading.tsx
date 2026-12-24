import { PageShell } from "@/components/layout/PageShell";
import { EntrySkeleton } from "./EntrySkeleton";

export default function EntryLoading() {
  return (
    <PageShell maxWidth="lg">
      <EntrySkeleton />
    </PageShell>
  );
}
