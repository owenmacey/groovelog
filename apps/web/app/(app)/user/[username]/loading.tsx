import { PageShell } from "@/components/layout/PageShell";
import { ProfileSkeleton } from "./ProfileSkeleton";

export default function UserLoading() {
  return (
    <PageShell maxWidth="lg">
      <ProfileSkeleton />
    </PageShell>
  );
}
